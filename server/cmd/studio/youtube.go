package main

import (
	"bytes"
	"encoding/json"
	"errors"
	"log"
	"net/http"
	"net/url"
	"os"
	"os/exec"
	"path/filepath"
	"regexp"
	"strconv"
	"strings"
	"sync"
	"time"
)

var youtubeVideoID = regexp.MustCompile(`^[A-Za-z0-9_-]{11}$`)

var errYouTubeURL = errors.New("unsupported YouTube video URL")

const youtubeCacheTTL = 24 * time.Hour

var youtubeProgress = regexp.MustCompile(`^(?:download:\s*|\[download\]\s+)?(\d+(?:\.\d+)?)%`)

// parseYouTubeURL returns the 11-character video id for a single YouTube video link.
func parseYouTubeURL(raw string) (string, error) {
	u, err := url.Parse(strings.TrimSpace(raw))
	if err != nil || u.User != nil || (u.Scheme != "https" && u.Scheme != "http") {
		return "", errYouTubeURL
	}
	host := strings.TrimPrefix(strings.ToLower(u.Hostname()), "www.")
	var id string
	switch host {
	case "youtu.be":
		id = strings.Trim(u.Path, "/")
	case "youtube.com", "m.youtube.com", "music.youtube.com", "youtube-nocookie.com":
		path := strings.Trim(u.Path, "/")
		switch {
		case path == "watch":
			id = u.Query().Get("v")
		case strings.HasPrefix(path, "shorts/"):
			id = strings.TrimPrefix(path, "shorts/")
		case strings.HasPrefix(path, "embed/"):
			id = strings.TrimPrefix(path, "embed/")
		case strings.HasPrefix(path, "live/"):
			id = strings.TrimPrefix(path, "live/")
		case strings.HasPrefix(path, "v/"):
			id = strings.TrimPrefix(path, "v/")
		}
	}
	if !youtubeVideoID.MatchString(id) {
		return "", errYouTubeURL
	}
	return id, nil
}

// youtube downloads single videos with yt-dlp into a local cache and streams progress as NDJSON.
type youtube struct {
	dir   string
	ytdlp string
	mu    sync.Mutex
	busy  map[string]bool
}

type downloadEvent struct {
	Type     string  `json:"type"`
	Percent  float64 `json:"percent"`
	ID       string  `json:"id,omitempty"`
	Title    string  `json:"title,omitempty"`
	Duration float64 `json:"duration,omitempty"`
	Code     string  `json:"code,omitempty"`
}

func newYouTube(dir, ytdlp string) (*youtube, error) {
	if dir == "" {
		dir = filepath.Join(os.TempDir(), "satisfying-studio")
	}
	if ytdlp == "" {
		ytdlp = "yt-dlp"
	}
	if err := os.MkdirAll(dir, 0o755); err != nil {
		return nil, err
	}
	yt := &youtube{dir: dir, ytdlp: ytdlp, busy: map[string]bool{}}
	yt.cleanup()
	return yt, nil
}

// cleanup removes cache entries older than youtubeCacheTTL.
func (y *youtube) cleanup() {
	entries, err := os.ReadDir(y.dir)
	if err != nil {
		return
	}
	for _, entry := range entries {
		if entry.IsDir() {
			continue
		}
		info, err := entry.Info()
		if err != nil || time.Since(info.ModTime()) <= youtubeCacheTTL {
			continue
		}
		_ = os.Remove(filepath.Join(y.dir, entry.Name()))
	}
}

func (y *youtube) acquire(id string) bool {
	y.mu.Lock()
	defer y.mu.Unlock()
	if y.busy[id] {
		return false
	}
	y.busy[id] = true
	return true
}

func (y *youtube) release(id string) {
	y.mu.Lock()
	delete(y.busy, id)
	y.mu.Unlock()
}

func (y *youtube) videoPath(id string) string { return filepath.Join(y.dir, id+".mp4") }

func (y *youtube) metaPath(id string) string { return filepath.Join(y.dir, id+".json") }

func (y *youtube) cached(id string) (downloadEvent, bool) {
	info, err := os.Stat(y.videoPath(id))
	if err != nil || !info.Mode().IsRegular() || info.Size() == 0 || time.Since(info.ModTime()) > youtubeCacheTTL {
		return downloadEvent{}, false
	}
	raw, err := os.ReadFile(y.metaPath(id))
	if err != nil {
		return downloadEvent{}, false
	}
	var meta downloadEvent
	if json.Unmarshal(raw, &meta) != nil || meta.Duration <= 0 || meta.ID != id {
		return downloadEvent{}, false
	}
	return meta, true
}

func (y *youtube) removeFiles(id string) {
	matches, _ := filepath.Glob(filepath.Join(y.dir, id+".*"))
	for _, match := range matches {
		if filepath.Ext(match) != ".json" {
			_ = os.Remove(match)
		}
	}
}

// lineWriter splits a byte stream into lines and hands each line to fn; writes are concurrency-safe.
type lineWriter struct {
	mu   sync.Mutex
	buf  []byte
	line func(string)
}

func (l *lineWriter) Write(p []byte) (int, error) {
	l.mu.Lock()
	defer l.mu.Unlock()
	l.buf = append(l.buf, p...)
	for {
		i := bytes.IndexByte(l.buf, '\n')
		if i < 0 {
			break
		}
		l.line(string(l.buf[:i]))
		l.buf = l.buf[i+1:]
	}
	if len(l.buf) > 8<<20 {
		l.buf = l.buf[:0]
	}
	return len(p), nil
}

func (l *lineWriter) Flush() {
	l.mu.Lock()
	defer l.mu.Unlock()
	if len(l.buf) > 0 {
		l.line(string(l.buf))
		l.buf = nil
	}
}

type eventWriter struct {
	mu  sync.Mutex
	w   http.ResponseWriter
	enc *json.Encoder
}

func (e *eventWriter) send(event downloadEvent) {
	e.mu.Lock()
	defer e.mu.Unlock()
	_ = e.enc.Encode(event)
	if flusher, ok := e.w.(http.Flusher); ok {
		flusher.Flush()
	}
}

func writeJSON(w http.ResponseWriter, status int, value any) {
	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(status)
	_ = json.NewEncoder(w).Encode(value)
}

func parseProgressPercent(line string) (float64, bool) {
	match := youtubeProgress.FindStringSubmatch(strings.TrimSpace(line))
	if match == nil {
		return 0, false
	}
	percent, err := strconv.ParseFloat(match[1], 64)
	if err != nil {
		return 0, false
	}
	return min(100, max(0, percent)), true
}

func (y *youtube) download(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodPost {
		w.Header().Set("Allow", "POST")
		http.Error(w, "Method Not Allowed", http.StatusMethodNotAllowed)
		return
	}
	if site := r.Header.Get("Sec-Fetch-Site"); site != "" && site != "same-origin" {
		http.Error(w, "Forbidden", http.StatusForbidden)
		return
	}
	var request struct {
		URL string `json:"url"`
	}
	if err := json.NewDecoder(http.MaxBytesReader(w, r.Body, 4096)).Decode(&request); err != nil {
		writeJSON(w, http.StatusBadRequest, downloadEvent{Type: "error", Code: "youtubeInvalid"})
		return
	}
	id, err := parseYouTubeURL(request.URL)
	if err != nil {
		writeJSON(w, http.StatusBadRequest, downloadEvent{Type: "error", Code: "youtubeInvalid"})
		return
	}

	w.Header().Set("Content-Type", "application/x-ndjson")
	w.Header().Set("Cache-Control", "no-store")
	w.WriteHeader(http.StatusOK)
	events := &eventWriter{w: w, enc: json.NewEncoder(w)}

	if meta, ok := y.cached(id); ok {
		events.send(downloadEvent{Type: "done", ID: id, Title: meta.Title, Duration: meta.Duration})
		return
	}
	if !y.acquire(id) {
		events.send(downloadEvent{Type: "error", Code: "youtubeBusy"})
		return
	}
	defer y.release(id)

	args := []string{
		"--no-playlist", "--no-warnings", "--no-color", "--newline",
		// --print-json implies quiet, which hides progress unless it is forced back on.
		"--progress", "--progress-template", "download:%(progress._percent_str)s",
		"--print-json",
		"--format", "bv*[ext=mp4][vcodec^=avc1][height<=2160]+ba[ext=m4a]/b[ext=mp4]/b[ext=m4a]",
		"--merge-output-format", "mp4",
		"--remux-video", "mp4",
		"--paths", y.dir,
		"--output", id + ".%(ext)s",
		"--", "https://www.youtube.com/watch?v=" + id,
	}
	cmd := exec.CommandContext(r.Context(), y.ytdlp, args...)
	var meta downloadEvent
	lastPercent := -1
	handleLine := func(line string) {
		line = strings.TrimSpace(line)
		if line == "" {
			return
		}
		if strings.HasPrefix(line, "{") {
			var info struct {
				Title    string  `json:"title"`
				Duration float64 `json:"duration"`
			}
			if json.Unmarshal([]byte(line), &info) == nil && info.Duration > 0 {
				meta = downloadEvent{Type: "done", ID: id, Title: info.Title, Duration: info.Duration}
			}
			return
		}
		if percent, ok := parseProgressPercent(line); ok {
			if rounded := int(percent); rounded != lastPercent {
				lastPercent = rounded
				events.send(downloadEvent{Type: "progress", Percent: float64(rounded)})
			}
		}
	}
	stdout := &lineWriter{line: handleLine}
	stderr := &lineWriter{line: handleLine}
	cmd.Stdout, cmd.Stderr = stdout, stderr
	runErr := cmd.Run()
	stdout.Flush()
	stderr.Flush()

	if runErr != nil || meta.Duration <= 0 {
		if runErr != nil && r.Context().Err() == nil {
			log.Printf("youtube %s: %v", id, runErr)
		}
		y.removeFiles(id)
		events.send(downloadEvent{Type: "error", Code: "youtubeFailed"})
		return
	}
	info, statErr := os.Stat(y.videoPath(id))
	if statErr != nil || !info.Mode().IsRegular() || info.Size() == 0 {
		y.removeFiles(id)
		events.send(downloadEvent{Type: "error", Code: "youtubeFailed"})
		return
	}
	if raw, err := json.Marshal(meta); err == nil {
		if err := os.WriteFile(y.metaPath(id), raw, 0o644); err != nil {
			log.Printf("youtube %s: save metadata: %v", id, err)
		}
	}
	events.send(meta)
}

// file serves a cached download; ServeContent handles Range requests needed for seeking and streaming reads.
func (y *youtube) file(w http.ResponseWriter, r *http.Request) {
	id := r.PathValue("id")
	if !youtubeVideoID.MatchString(id) {
		http.NotFound(w, r)
		return
	}
	f, err := os.Open(y.videoPath(id))
	if err != nil {
		http.NotFound(w, r)
		return
	}
	defer f.Close()
	info, err := f.Stat()
	if err != nil || !info.Mode().IsRegular() || info.Size() == 0 {
		http.NotFound(w, r)
		return
	}
	w.Header().Set("Content-Type", "video/mp4")
	http.ServeContent(w, r, id+".mp4", info.ModTime(), f)
}

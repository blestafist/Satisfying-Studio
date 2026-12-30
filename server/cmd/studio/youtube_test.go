package main

import (
	"encoding/json"
	"io"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"strings"
	"testing"
	"time"
)

func TestParseYouTubeURL(t *testing.T) {
	const id = "dQw4w9WgXcQ"
	for _, raw := range []string{
		"https://www.youtube.com/watch?v=" + id,
		"https://youtube.com/watch?v=" + id + "&list=PL123&t=42",
		" https://youtu.be/" + id + "?si=abc ",
		"https://www.youtube.com/shorts/" + id,
		"https://m.youtube.com/shorts/" + id + "?feature=share",
		"https://www.youtube.com/embed/" + id,
		"https://www.youtube-nocookie.com/embed/" + id,
		"https://music.youtube.com/watch?v=" + id,
		"https://www.youtube.com/live/" + id,
		"http://youtu.be/" + id,
	} {
		got, err := parseYouTubeURL(raw)
		if err != nil || got != id {
			t.Errorf("parseYouTubeURL(%q) = %q, %v; want %q", raw, got, err, id)
		}
	}
	for _, raw := range []string{
		"",
		"youtube.com/watch?v=" + id,
		"javascript:alert(1)",
		"ftp://youtube.com/watch?v=" + id,
		"https://vimeo.com/12345",
		"https://youtube.com.evil.example/watch?v=" + id,
		"https://evil.example/watch?v=" + id,
		"https://user@youtube.com/watch?v=" + id,
		"https://www.youtube.com/watch",
		"https://www.youtube.com/watch?v=short",
		"https://www.youtube.com/watch?v=" + id + "extra",
		"https://www.youtube.com/watch?v=" + id + "%20",
		"https://www.youtube.com/playlist?list=PL123",
		"https://youtu.be/",
		"https://youtu.be/" + id + "/extra",
		"https://www.youtube.com/shorts/" + id + "/extra",
	} {
		if got, err := parseYouTubeURL(raw); err == nil {
			t.Errorf("parseYouTubeURL(%q) = %q; want error", raw, got)
		}
	}
}

func fakeYouTube(t *testing.T, script string) (yt *youtube, cache string) {
	t.Helper()
	bin := filepath.Join(t.TempDir(), "yt-dlp")
	if err := os.WriteFile(bin, []byte("#!/bin/sh\n"+script), 0o755); err != nil {
		t.Fatal(err)
	}
	cache = t.TempDir()
	yt, err := newYouTube(cache, bin)
	if err != nil {
		t.Fatal(err)
	}
	return yt, cache
}

func readEvents(t *testing.T, res *http.Response) []downloadEvent {
	t.Helper()
	defer res.Body.Close()
	dec := json.NewDecoder(res.Body)
	var events []downloadEvent
	for {
		var event downloadEvent
		err := dec.Decode(&event)
		if err == io.EOF {
			return events
		}
		if err != nil {
			t.Fatalf("decode event: %v", err)
		}
		events = append(events, event)
	}
}

func postYouTube(t *testing.T, handler http.Handler, url string) *httptest.ResponseRecorder {
	t.Helper()
	body := strings.NewReader(`{"url":"` + url + `"}`)
	request := httptest.NewRequest(http.MethodPost, "/api/youtube/download", body)
	request.Header.Set("Content-Type", "application/json")
	rec := httptest.NewRecorder()
	handler.ServeHTTP(rec, request)
	return rec
}

const fakeDownloadScript = `
dir=""
out=""
while [ $# -gt 0 ]; do
  case "$1" in
    --paths) dir="$2"; shift 2 ;;
    --output) out="$2"; shift 2 ;;
    *) shift ;;
  esac
done
id="${out%%.*}"
echo x >> "$0.calls"
echo "  25.0%"
echo " 100.0%"
echo "{\"id\":\"$id\",\"title\":\"Test video\",\"duration\":42.5}"
printf 'fake mp4 bytes' > "$dir/$id.mp4"
`

func TestYouTubeDownloadAndCache(t *testing.T) {
	yt, cache := fakeYouTube(t, fakeDownloadScript)
	handler := http.HandlerFunc(yt.download)

	rec := postYouTube(t, handler, "https://youtu.be/dQw4w9WgXcQ")
	if rec.Code != http.StatusOK || rec.Header().Get("Content-Type") != "application/x-ndjson" {
		t.Fatalf("status = %d, content type = %q", rec.Code, rec.Header().Get("Content-Type"))
	}
	events := readEvents(t, rec.Result())
	if len(events) == 0 || events[len(events)-1] != (downloadEvent{Type: "done", ID: "dQw4w9WgXcQ", Title: "Test video", Duration: 42.5}) {
		t.Fatalf("unexpected events: %+v", events)
	}
	if len(events) != 3 || events[0].Type != "progress" || events[0].Percent != 25 || events[1].Percent != 100 {
		t.Fatalf("expected two progress events before done: %+v", events)
	}
	if info, err := os.Stat(filepath.Join(cache, "dQw4w9WgXcQ.mp4")); err != nil || info.Size() == 0 {
		t.Fatalf("downloaded file missing: %v", err)
	}

	cached := readEvents(t, postYouTube(t, handler, "https://www.youtube.com/watch?v=dQw4w9WgXcQ&list=PL1").Result())
	if len(cached) != 1 || cached[0] != events[len(events)-1] {
		t.Fatalf("cached response = %+v", cached)
	}
	calls, err := os.ReadFile(yt.ytdlp + ".calls")
	if err != nil || strings.Count(string(calls), "x") != 1 {
		t.Fatalf("yt-dlp calls = %q, %v; want 1", calls, err)
	}
}

func TestYouTubeDownloadErrors(t *testing.T) {
	t.Run("yt-dlp fails", func(t *testing.T) {
		yt, cache := fakeYouTube(t, "echo '[youtube] ERROR: unavailable' >&2\nexit 1\n")
		events := readEvents(t, postYouTube(t, http.HandlerFunc(yt.download), "https://youtu.be/dQw4w9WgXcQ").Result())
		if len(events) != 1 || events[0].Type != "error" || events[0].Code != "youtubeFailed" {
			t.Fatalf("events = %+v", events)
		}
		if matches, _ := filepath.Glob(filepath.Join(cache, "*.mp4")); len(matches) != 0 {
			t.Fatalf("leftover files: %v", matches)
		}
	})
	t.Run("missing binary", func(t *testing.T) {
		yt, err := newYouTube(t.TempDir(), filepath.Join(t.TempDir(), "missing-yt-dlp"))
		if err != nil {
			t.Fatal(err)
		}
		events := readEvents(t, postYouTube(t, http.HandlerFunc(yt.download), "https://youtu.be/dQw4w9WgXcQ").Result())
		if len(events) != 1 || events[0].Type != "error" || events[0].Code != "youtubeFailed" {
			t.Fatalf("events = %+v", events)
		}
	})
	t.Run("invalid url", func(t *testing.T) {
		yt, _ := fakeYouTube(t, fakeDownloadScript)
		rec := postYouTube(t, http.HandlerFunc(yt.download), "https://vimeo.com/1")
		if rec.Code != http.StatusBadRequest || !strings.Contains(rec.Body.String(), `"youtubeInvalid"`) {
			t.Fatalf("status = %d, body = %q", rec.Code, rec.Body.String())
		}
	})
	t.Run("cross-site", func(t *testing.T) {
		yt, _ := fakeYouTube(t, fakeDownloadScript)
		request := httptest.NewRequest(http.MethodPost, "/api/youtube/download", strings.NewReader(`{"url":"https://youtu.be/dQw4w9WgXcQ"}`))
		request.Header.Set("Sec-Fetch-Site", "cross-site")
		rec := httptest.NewRecorder()
		yt.download(rec, request)
		if rec.Code != http.StatusForbidden {
			t.Fatalf("status = %d", rec.Code)
		}
	})
	t.Run("already downloading", func(t *testing.T) {
		yt, _ := fakeYouTube(t, fakeDownloadScript)
		if !yt.acquire("dQw4w9WgXcQ") {
			t.Fatal("acquire failed")
		}
		defer yt.release("dQw4w9WgXcQ")
		events := readEvents(t, postYouTube(t, http.HandlerFunc(yt.download), "https://youtu.be/dQw4w9WgXcQ").Result())
		if len(events) != 1 || events[0].Type != "error" || events[0].Code != "youtubeBusy" {
			t.Fatalf("events = %+v", events)
		}
	})
}

func TestParseProgressPercent(t *testing.T) {
	for line, want := range map[string]float64{
		"download:  12.3%":            12.3,
		"  0.2%":                      0.2,
		"download: 100.0%":            100,
		"download: 150%":              100,
		"[download]  45.6% of 4.0MiB": 45.6,
	} {
		got, ok := parseProgressPercent(line)
		if !ok || got != want {
			t.Errorf("parseProgressPercent(%q) = %v, %v; want %v", line, got, ok, want)
		}
	}
	for _, line := range []string{"", "download: n/a", "[info] Downloading", "progress 12.3%", "12.3"} {
		if got, ok := parseProgressPercent(line); ok {
			t.Errorf("parseProgressPercent(%q) = %v; want not ok", line, got)
		}
	}
}

func TestYouTubeFile(t *testing.T) {
	yt, cache := fakeYouTube(t, fakeDownloadScript)
	content := "0123456789abcdef"
	if err := os.WriteFile(filepath.Join(cache, "dQw4w9WgXcQ.mp4"), []byte(content), 0o644); err != nil {
		t.Fatal(err)
	}
	mux := http.NewServeMux()
	mux.HandleFunc("GET /api/youtube/file/{id}", yt.file)

	rec := httptest.NewRecorder()
	mux.ServeHTTP(rec, httptest.NewRequest(http.MethodGet, "/api/youtube/file/dQw4w9WgXcQ", nil))
	if rec.Code != 200 || rec.Body.String() != content || rec.Header().Get("Content-Type") != "video/mp4" || rec.Header().Get("Accept-Ranges") != "bytes" {
		t.Fatalf("full response: status %d, type %q, ranges %q, body %q", rec.Code, rec.Header().Get("Content-Type"), rec.Header().Get("Accept-Ranges"), rec.Body.String())
	}

	request := httptest.NewRequest(http.MethodGet, "/api/youtube/file/dQw4w9WgXcQ", nil)
	request.Header.Set("Range", "bytes=2-5")
	rec = httptest.NewRecorder()
	mux.ServeHTTP(rec, request)
	if rec.Code != http.StatusPartialContent || rec.Body.String() != "2345" || rec.Header().Get("Content-Range") != "bytes 2-5/16" {
		t.Fatalf("range response: status %d, range %q, body %q", rec.Code, rec.Header().Get("Content-Range"), rec.Body.String())
	}

	for _, path := range []string{"/api/youtube/file/short", "/api/youtube/file/aaaaaaaaaaa", "/api/youtube/file/..%2F..%2Fsecret"} {
		rec = httptest.NewRecorder()
		mux.ServeHTTP(rec, httptest.NewRequest(http.MethodGet, path, nil))
		if rec.Code != http.StatusNotFound {
			t.Errorf("%s: status %d; want 404", path, rec.Code)
		}
	}
}

func TestYouTubeCleanup(t *testing.T) {
	yt, cache := fakeYouTube(t, fakeDownloadScript)
	old := filepath.Join(cache, "old.mp4")
	fresh := filepath.Join(cache, "fresh.mp4")
	for _, name := range []string{old, fresh} {
		if err := os.WriteFile(name, []byte("x"), 0o644); err != nil {
			t.Fatal(err)
		}
	}
	expired := time.Now().Add(-youtubeCacheTTL - time.Hour)
	if err := os.Chtimes(old, expired, expired); err != nil {
		t.Fatal(err)
	}
	yt.cleanup()
	if _, err := os.Stat(old); !os.IsNotExist(err) {
		t.Fatalf("expired cache file still exists: %v", err)
	}
	if _, err := os.Stat(fresh); err != nil {
		t.Fatalf("fresh cache file removed: %v", err)
	}
}

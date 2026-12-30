package main

import (
	"errors"
	"net/url"
	"regexp"
	"strings"
)

var youtubeVideoID = regexp.MustCompile(`^[A-Za-z0-9_-]{11}$`)

var errYouTubeURL = errors.New("unsupported YouTube video URL")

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

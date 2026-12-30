package main

import "testing"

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

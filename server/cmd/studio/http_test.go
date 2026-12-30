package main

import (
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"strings"
	"testing"
)

func TestStudioHandler(t *testing.T) {
	dir := t.TempDir()
	if err := os.Mkdir(filepath.Join(dir, "assets"), 0755); err != nil {
		t.Fatal(err)
	}
	for name, data := range map[string]string{
		"index.html":       "<!doctype html><title>Satisfying Studio</title>",
		"assets/worker.js": "export {};",
		"assets/core.wasm": "\x00asm\x01\x00\x00\x00",
	} {
		if err := os.WriteFile(filepath.Join(dir, name), []byte(data), 0644); err != nil {
			t.Fatal(err)
		}
	}
	outside := filepath.Join(t.TempDir(), "outside.txt")
	if err := os.WriteFile(outside, []byte("outside the web root"), 0600); err != nil {
		t.Fatal(err)
	}
	if err := os.Symlink(outside, filepath.Join(dir, "outside.txt")); err != nil {
		t.Fatal(err)
	}
	root, err := os.OpenRoot(dir)
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() { _ = root.Close() })
	yt, err := newYouTube(t.TempDir(), "yt-dlp")
	if err != nil {
		t.Fatal(err)
	}
	handler := studioHandler(root, yt)

	for _, tc := range []struct {
		method, url string
		status      int
		mime, body  string
	}{
		{"GET", "/", 200, "text/html", "Satisfying Studio"},
		{"HEAD", "/", 200, "text/html", ""},
		{"GET", "/healthz", 200, "text/plain", "ok\n"},
		{"HEAD", "/healthz", 200, "text/plain", ""},
		{"GET", "/assets/worker.js", 200, "text/javascript", "export {};"},
		{"GET", "/assets/core.wasm", 200, "application/wasm", "\x00asm"},
		{"GET", "/assets/missing.js", 404, "text/plain", "404"},
		{"GET", "/assets/", 404, "text/plain", "404"},
		{"GET", "/assets/%2e%2e/index.html", 404, "text/plain", "404"},
		{"GET", "/outside.txt", 404, "text/plain", "404"},
		{"POST", "/", 405, "text/plain", "Method Not Allowed"},
	} {
		t.Run(tc.method+" "+tc.url, func(t *testing.T) {
			w := httptest.NewRecorder()
			handler.ServeHTTP(w, httptest.NewRequest(tc.method, tc.url, nil))
			mime := w.Header().Get("Content-Type")
			if !strings.HasPrefix(mime, tc.mime) || w.Code != tc.status {
				t.Fatalf("status = %d, content type = %q; want %d, %q", w.Code, mime, tc.status, tc.mime)
			}
			if body := w.Body.String(); !strings.Contains(body, tc.body) || tc.method == http.MethodHead && body != "" {
				t.Fatalf("unexpected body: %q", body)
			}
			if w.Header().Get("X-Content-Type-Options") != "nosniff" {
				t.Fatal("missing nosniff")
			}
		})
	}
}

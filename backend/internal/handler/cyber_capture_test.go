package handler

import (
	"crypto/sha256"
	"encoding/base64"
	"encoding/hex"
	"encoding/json"
	"os"
	"path/filepath"
	"testing"
	"time"

	"github.com/Wei-Shaw/sub2api/internal/service"
	"github.com/stretchr/testify/require"
)

func TestSaveCyberCapture_WritesUnifiedDocument(t *testing.T) {
	dir := t.TempDir()
	t.Setenv(cyberCaptureDirEnv, dir)

	cst := time.FixedZone("CST", 8*60*60)
	created := time.Date(2026, 12, 29, 21, 42, 52, 0, cst)
	rawBody := []byte(`{"model":"gpt-6.3-astra","input":"<script>alert(1)</script>"}`)
	groupID := int64(2)

	path, err := saveCyberCapture(cyberCaptureInput{
		CreatedAt:       created,
		RequestID:       "b35957cd-3164-422f-b6ed-6d43330097f3",
		ClientRequestID: "809b421e-efb5-40b1-b3ae-6f88c39eefbf",
		UserID:          6,
		UserEmail:       "user@example.com",
		APIKeyID:        9,
		APIKeyName:      "default",
		GroupID:         &groupID,
		GroupName:       "Codex-Pro",
		AccountID:       12,
		AccountEmail:    "account@example.com",
		Model:           "gpt-6.3-astra",
		RequestPath:     "/v1/responses",
		InboundEndpoint: "/v1/responses",
		Stream:          true,
		ClientIP:        "188.253.121.169",
		UserAgent:       "T3 Code/0.180.0",
		UpstreamStatus:  200,
		UpstreamMessage: "cyber_policy: flagged",
		UpstreamBody:    `{"error":{"code":"cyber_policy"}}`,
		RequestBody:     rawBody,
	})
	require.NoError(t, err)

	want := filepath.Join(dir, "2026-12-29", "20261229-214252_u6_a12_b35957cd-3164-422f-b6ed-6d43330097f3.json")
	require.Equal(t, want, path)

	info, err := os.Stat(path)
	require.NoError(t, err)
	require.Equal(t, os.FileMode(0o600), info.Mode().Perm())
	dirInfo, err := os.Stat(filepath.Dir(path))
	require.NoError(t, err)
	require.Equal(t, os.FileMode(0o700), dirInfo.Mode().Perm())

	data, err := os.ReadFile(path)
	require.NoError(t, err)
	// EscapeHTML=false: 原文中的 HTML 不被转义。
	require.Contains(t, string(data), "<script>alert(1)</script>")

	var doc map[string]any
	require.NoError(t, json.Unmarshal(data, &doc))
	require.Equal(t, cyberCaptureSchemaVersion, doc["schema_version"])
	require.Equal(t, "b35957cd-3164-422f-b6ed-6d43330097f3", doc["request_id"])
	require.Equal(t, "809b421e-efb5-40b1-b3ae-6f88c39eefbf", doc["client_request_id"])
	require.Equal(t, float64(6), doc["user_id"])
	require.Equal(t, "user@example.com", doc["user_email"])
	require.Equal(t, float64(9), doc["api_key_id"])
	require.Equal(t, "default", doc["api_key_name"])
	require.Equal(t, float64(2), doc["group_id"])
	require.Equal(t, "Codex-Pro", doc["group_name"])
	require.Equal(t, float64(12), doc["account_id"])
	require.Equal(t, "account@example.com", doc["account_email"])
	require.Equal(t, "gpt-6.3-astra", doc["model"])
	require.Equal(t, "/v1/responses", doc["request_path"])
	require.Equal(t, true, doc["stream"])
	require.Equal(t, "188.253.121.169", doc["client_ip"])
	require.Equal(t, float64(200), doc["upstream_status"])
	require.Equal(t, string(rawBody), doc["raw_request_body"])
	require.Equal(t, "utf8", doc["request_body_encoding"])
	require.Equal(t, float64(len(rawBody)), doc["request_body_size"])
	sum := sha256.Sum256(rawBody)
	require.Equal(t, hex.EncodeToString(sum[:]), doc["request_body_sha256"])
}

func TestSaveCyberCapture_DisabledWithoutEnv(t *testing.T) {
	t.Setenv(cyberCaptureDirEnv, "")
	path, err := saveCyberCapture(cyberCaptureInput{RequestID: "req-1"})
	require.NoError(t, err)
	require.Empty(t, path)
}

func TestSaveCyberCapture_NonUTF8BodyUsesBase64(t *testing.T) {
	dir := t.TempDir()
	t.Setenv(cyberCaptureDirEnv, dir)
	body := []byte{0xff, 0xfe, 'a', 'b'}
	path, err := saveCyberCapture(cyberCaptureInput{
		CreatedAt:   time.Date(2026, 12, 29, 1, 2, 3, 0, time.UTC),
		RequestID:   "req-binary",
		RequestBody: body,
	})
	require.NoError(t, err)
	data, err := os.ReadFile(path)
	require.NoError(t, err)
	var doc map[string]any
	require.NoError(t, json.Unmarshal(data, &doc))
	require.Equal(t, "base64", doc["request_body_encoding"])
	require.Equal(t, base64.StdEncoding.EncodeToString(body), doc["raw_request_body"])
}

func TestSaveCyberCapture_SanitizesRequestIDForFilename(t *testing.T) {
	dir := t.TempDir()
	t.Setenv(cyberCaptureDirEnv, dir)
	path, err := saveCyberCapture(cyberCaptureInput{
		CreatedAt: time.Date(2026, 12, 29, 1, 2, 3, 0, time.UTC),
		RequestID: "../../etc/passwd",
	})
	require.NoError(t, err)
	require.NotContains(t, filepath.Base(path), "..")
	require.Equal(t, filepath.Join(dir, "2026-12-29"), filepath.Dir(path))
}

func TestRecordCyberPolicyIfMarked_WritesCaptureFile(t *testing.T) {
	dir := t.TempDir()
	t.Setenv(cyberCaptureDirEnv, dir)

	c := newTestGinContext()
	c.Writer.Header().Set("X-Request-Id", "req-capture-1")
	service.MarkOpsCyberPolicy(c, service.CyberPolicyMark{
		Message:        "flagged",
		Body:           `{"error":{"code":"cyber_policy"}}`,
		UpstreamStatus: 200,
	})

	h := &OpenAIGatewayHandler{}
	body := []byte(`{"model":"gpt-6.3-astra","input":"hello"}`)
	h.recordCyberPolicyIfMarked(c, nil, nil, nil, "gpt-6.3-astra", true, body, service.ChannelUsageFields{}, "")

	deadline := time.Now().Add(2 * time.Second)
	var matches []string
	for time.Now().Before(deadline) {
		matches, _ = filepath.Glob(filepath.Join(dir, "*", "*_req-capture-1.json"))
		if len(matches) == 1 {
			break
		}
		time.Sleep(10 * time.Millisecond)
	}
	require.Len(t, matches, 1)

	data, err := os.ReadFile(matches[0])
	require.NoError(t, err)
	var doc map[string]any
	require.NoError(t, json.Unmarshal(data, &doc))
	require.Equal(t, "req-capture-1", doc["request_id"])
	require.Equal(t, string(body), doc["raw_request_body"])
}

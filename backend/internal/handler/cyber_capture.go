package handler

import (
	"bytes"
	"crypto/sha256"
	"encoding/base64"
	"encoding/hex"
	"encoding/json"
	"fmt"
	"os"
	"path/filepath"
	"strings"
	"time"
	"unicode/utf8"
)

const (
	cyberCaptureSchemaVersion = "tokenpool.cyber_capture.v1"
	cyberCaptureDirEnv        = "CYBER_CAPTURE_DIR"
	cyberCaptureDateLayout    = "2006-01-02"
	cyberCaptureFileLayout    = "20060102-150405"
	cyberCaptureMaxRequestID  = 120
)

type cyberCaptureUpstreamError struct {
	Message string `json:"message"`
	Body    string `json:"body"`
}

// cyberCaptureDocument 是 cyber_policy 命中请求留档的统一 JSON 格式。
// 详细规范见 docs/services/sub2api/codex_cyber_policy_capture.md。
type cyberCaptureDocument struct {
	SchemaVersion       string                    `json:"schema_version"`
	CapturedAt          string                    `json:"captured_at"`
	RequestID           string                    `json:"request_id"`
	ClientRequestID     string                    `json:"client_request_id"`
	UserID              int64                     `json:"user_id"`
	UserEmail           string                    `json:"user_email"`
	APIKeyID            int64                     `json:"api_key_id"`
	APIKeyName          string                    `json:"api_key_name"`
	GroupID             *int64                    `json:"group_id"`
	GroupName           string                    `json:"group_name"`
	AccountID           int64                     `json:"account_id"`
	AccountEmail        string                    `json:"account_email"`
	Model               string                    `json:"model"`
	RequestPath         string                    `json:"request_path"`
	InboundEndpoint     string                    `json:"inbound_endpoint"`
	Stream              bool                      `json:"stream"`
	ClientIP            string                    `json:"client_ip"`
	UserAgent           string                    `json:"user_agent"`
	UpstreamStatus      int                       `json:"upstream_status"`
	UpstreamError       cyberCaptureUpstreamError `json:"upstream_error"`
	RequestBodySize     int                       `json:"request_body_size"`
	RequestBodySHA256   string                    `json:"request_body_sha256"`
	RequestBodyEncoding string                    `json:"request_body_encoding"`
	RawRequestBody      string                    `json:"raw_request_body"`
}

type cyberCaptureInput struct {
	CreatedAt       time.Time
	RequestID       string
	ClientRequestID string
	UserID          int64
	UserEmail       string
	APIKeyID        int64
	APIKeyName      string
	GroupID         *int64
	GroupName       string
	AccountID       int64
	AccountEmail    string
	Model           string
	RequestPath     string
	InboundEndpoint string
	Stream          bool
	ClientIP        string
	UserAgent       string
	UpstreamStatus  int
	UpstreamMessage string
	UpstreamBody    string
	RequestBody     []byte
}

func cyberCaptureLocation() *time.Location {
	if loc, err := time.LoadLocation("Asia/Shanghai"); err == nil {
		return loc
	}
	return time.FixedZone("CST", 8*60*60)
}

// cyberCaptureRootDir 返回留档根目录；未配置 CYBER_CAPTURE_DIR 时返回空（功能关闭）。
func cyberCaptureRootDir() string {
	return strings.TrimSpace(os.Getenv(cyberCaptureDirEnv))
}

func sanitizeCyberCaptureRequestID(raw string) string {
	raw = strings.TrimSpace(raw)
	if raw == "" {
		return "no-request-id"
	}
	var b strings.Builder
	for _, r := range raw {
		switch {
		case r >= 'a' && r <= 'z', r >= 'A' && r <= 'Z', r >= '0' && r <= '9', r == '-', r == '_':
			b.WriteRune(r)
		default:
			b.WriteByte('_')
		}
	}
	out := b.String()
	if len(out) > cyberCaptureMaxRequestID {
		out = out[:cyberCaptureMaxRequestID]
	}
	if out == "" {
		return "no-request-id"
	}
	return out
}

func buildCyberCaptureDocument(in cyberCaptureInput, capturedAt time.Time) cyberCaptureDocument {
	doc := cyberCaptureDocument{
		SchemaVersion:   cyberCaptureSchemaVersion,
		CapturedAt:      capturedAt.In(cyberCaptureLocation()).Format(time.RFC3339),
		RequestID:       strings.TrimSpace(in.RequestID),
		ClientRequestID: strings.TrimSpace(in.ClientRequestID),
		UserID:          in.UserID,
		UserEmail:       strings.TrimSpace(in.UserEmail),
		APIKeyID:        in.APIKeyID,
		APIKeyName:      strings.TrimSpace(in.APIKeyName),
		GroupID:         in.GroupID,
		GroupName:       strings.TrimSpace(in.GroupName),
		AccountID:       in.AccountID,
		AccountEmail:    strings.TrimSpace(in.AccountEmail),
		Model:           strings.TrimSpace(in.Model),
		RequestPath:     strings.TrimSpace(in.RequestPath),
		InboundEndpoint: strings.TrimSpace(in.InboundEndpoint),
		Stream:          in.Stream,
		ClientIP:        strings.TrimSpace(in.ClientIP),
		UserAgent:       strings.TrimSpace(in.UserAgent),
		UpstreamStatus:  in.UpstreamStatus,
		UpstreamError: cyberCaptureUpstreamError{
			Message: in.UpstreamMessage,
			Body:    in.UpstreamBody,
		},
		RequestBodySize: len(in.RequestBody),
	}
	sum := sha256.Sum256(in.RequestBody)
	doc.RequestBodySHA256 = hex.EncodeToString(sum[:])
	if utf8.Valid(in.RequestBody) {
		doc.RequestBodyEncoding = "utf8"
		doc.RawRequestBody = string(in.RequestBody)
	} else {
		doc.RequestBodyEncoding = "base64"
		doc.RawRequestBody = base64.StdEncoding.EncodeToString(in.RequestBody)
	}
	return doc
}

// saveCyberCapture 把一次 cyber_policy 命中请求写成统一格式的 JSON 文件。
// 未配置 CYBER_CAPTURE_DIR 时返回空路径（功能关闭）；写入失败返回 error，不写内容。
func saveCyberCapture(in cyberCaptureInput) (string, error) {
	root := cyberCaptureRootDir()
	if root == "" {
		return "", nil
	}
	loc := cyberCaptureLocation()
	createdAt := in.CreatedAt
	if createdAt.IsZero() {
		createdAt = time.Now()
	}
	local := createdAt.In(loc)
	dir := filepath.Join(root, local.Format(cyberCaptureDateLayout))
	if err := os.MkdirAll(dir, 0o700); err != nil {
		return "", err
	}
	doc := buildCyberCaptureDocument(in, time.Now())

	var buf bytes.Buffer
	enc := json.NewEncoder(&buf)
	enc.SetEscapeHTML(false)
	enc.SetIndent("", "  ")
	if err := enc.Encode(doc); err != nil {
		return "", err
	}

	name := fmt.Sprintf("%s_u%d_a%d_%s.json",
		local.Format(cyberCaptureFileLayout), in.UserID, in.AccountID, sanitizeCyberCaptureRequestID(in.RequestID))
	finalPath := filepath.Join(dir, name)

	tmp, err := os.CreateTemp(dir, ".cyber-capture-*.tmp")
	if err != nil {
		return "", err
	}
	tmpPath := tmp.Name()
	cleanup := func() {
		_ = tmp.Close()
		_ = os.Remove(tmpPath)
	}
	if err := tmp.Chmod(0o600); err != nil {
		cleanup()
		return "", err
	}
	if _, err := tmp.Write(buf.Bytes()); err != nil {
		cleanup()
		return "", err
	}
	if err := tmp.Close(); err != nil {
		_ = os.Remove(tmpPath)
		return "", err
	}
	if err := os.Rename(tmpPath, finalPath); err != nil {
		_ = os.Remove(tmpPath)
		return "", err
	}
	return finalPath, nil
}

package main

import (
	"crypto/hmac"
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"fmt"
	"io"
	"log"
	"net/http"
	"os"
	"strings"
	"time"

	"github.com/gin-gonic/gin"
)

// WebhookEnvelope 表示白箱组织级 Webhook 推送的通用外层结构
type WebhookEnvelope struct {
	EventID    string          `json:"eventId"`
	EventType  string          `json:"eventType"`
	OccurredAt string          `json:"occurredAt"`
	OrgID      string          `json:"orgId"`
	Actor      *UserSummary    `json:"actor"`
	Data       json.RawMessage `json:"data"`
}

type UserSummary struct {
	UserID   string `json:"userId"`
	Nickname string `json:"nickname"`
	Username string `json:"username"`
}

type ProjectSummary struct {
	ID    string `json:"id"`
	Title string `json:"title"`
}

type ItemSummary struct {
	ID    string `json:"id"`
	Title string `json:"title"`
}

type NamedRef struct {
	ID   string `json:"id"`
	Name string `json:"name"`
}

var supportedEvents = []string{
	"webhook.ping",
	"project.created",
	"item.created",
	"item.completed",
	"task.claimed",
	"task.abandoned",
	"task.submitted",
	"task.unlocked",
	"task.rejected",
	"member.join_applied",
	"deletion.requested",
}

func main() {
	r := gin.Default()

	// 服务概览（EdgeOne 云函数挂载路径：GET /api）
	r.GET("/", func(c *gin.Context) {
		c.JSON(http.StatusOK, gin.H{
			"service":         "shirohako-webhook-example",
			"framework":       "Go Gin",
			"endpoint":        "POST /api/webhook",
			"supportedEvents": supportedEvents,
		})
	})

	// 白箱 Webhook 接收端点（EdgeOne 云函数挂载路径：POST /api/webhook）
	r.POST("/webhook", handleWebhook)

	// EdgeOne Makers Go 云函数固定监听 :9000
	r.Run(":9000")
}

func handleWebhook(c *gin.Context) {
	// 先读取原始请求体，确保后续签名校验使用未经反序列化的原始字节流
	rawBody, err := io.ReadAll(c.Request.Body)
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"ok": false, "error": "Failed to read request body"})
		return
	}

	// 若环境变量配置了 SHIROHAKO_WEBHOOK_SECRET（whsec_...），则校验 X-Longlian-Signature
	verified := false
	if secret := os.Getenv("SHIROHAKO_WEBHOOK_SECRET"); secret != "" {
		if !verifySignature(secret, c.GetHeader("X-Longlian-Timestamp"), c.GetHeader("X-Longlian-Signature"), rawBody) {
			log.Println("[白箱 Webhook] 签名校验失败")
			c.JSON(http.StatusUnauthorized, gin.H{"ok": false, "verified": false, "error": "Invalid signature"})
			return
		}
		verified = true
	} else {
		log.Println("[白箱 Webhook] 未检测到 SHIROHAKO_WEBHOOK_SECRET，跳过签名校验")
	}

	var envelope WebhookEnvelope
	if err := json.Unmarshal(rawBody, &envelope); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"ok": false, "error": "Invalid JSON body"})
		return
	}

	// 优先使用请求体中的 eventType，其次读取请求头 X-Longlian-Event
	eventType := envelope.EventType
	if eventType == "" {
		eventType = c.GetHeader("X-Longlian-Event")
	}
	if eventType == "" {
		eventType = "unknown"
	}

	deliveryID := c.GetHeader("X-Longlian-Delivery")
	message := formatWebhookMessage(eventType, envelope, deliveryID)

	// 打印人类可读的中文文案到函数日志
	log.Println(message)

	c.JSON(http.StatusOK, gin.H{
		"ok":         true,
		"verified":   verified,
		"eventId":    envelope.EventID,
		"eventType":  eventType,
		"deliveryId": deliveryID,
		"message":    message,
	})
}

// verifySignature 校验 X-Longlian-Signature：sha256= + lowercase HMAC-SHA256(secret, "{timestamp}.{rawBody}")
func verifySignature(secret, timestamp, signature string, rawBody []byte) bool {
	if timestamp == "" || signature == "" {
		return false
	}
	mac := hmac.New(sha256.New, []byte(secret))
	mac.Write([]byte(timestamp))
	mac.Write([]byte("."))
	mac.Write(rawBody)
	expected := "sha256=" + hex.EncodeToString(mac.Sum(nil))
	return hmac.Equal([]byte(expected), []byte(strings.TrimSpace(signature)))
}

func formatUser(u *UserSummary, fallback string) string {
	if u == nil {
		return fallback
	}
	if u.Nickname != "" {
		return u.Nickname
	}
	if u.Username != "" {
		return u.Username
	}
	if u.UserID != "" {
		return u.UserID
	}
	return fallback
}

func formatProjectItem(p *ProjectSummary, item *ItemSummary) string {
	projectTitle := "未知企划"
	if p != nil && p.Title != "" {
		projectTitle = p.Title
	}
	itemTitle := "未知项目"
	if item != nil && item.Title != "" {
		itemTitle = item.Title
	}
	return fmt.Sprintf("企划「%s」- 项目「%s」", projectTitle, itemTitle)
}

func formatWebhookMessage(eventType string, env WebhookEnvelope, deliveryID string) string {
	summary := formatEventSummary(eventType, env)

	occurredAt := env.OccurredAt
	if occurredAt == "" {
		occurredAt = time.Now().Format(time.RFC3339)
	}

	meta := []string{fmt.Sprintf("event=%s", eventType)}
	if env.EventID != "" {
		meta = append(meta, fmt.Sprintf("eventId=%s", env.EventID))
	}
	if deliveryID != "" {
		meta = append(meta, fmt.Sprintf("deliveryId=%s", deliveryID))
	}

	return fmt.Sprintf("[白箱 Webhook][%s] %s (%s)", occurredAt, summary, strings.Join(meta, ", "))
}

// formatEventSummary 将 11 种白箱 Webhook 事件格式化为人类可读的中文文案
func formatEventSummary(eventType string, env WebhookEnvelope) string {
	switch eventType {
	case "webhook.ping":
		var d struct {
			EndpointID string `json:"endpointId"`
			Message    string `json:"message"`
		}
		_ = json.Unmarshal(env.Data, &d)
		if d.Message == "" {
			d.Message = "pong"
		}
		return fmt.Sprintf("连通性测试成功（endpointId=%s，message=%s）", d.EndpointID, d.Message)

	case "project.created":
		var d struct {
			ProjectID   string       `json:"projectId"`
			Title       string       `json:"title"`
			ProjectType *NamedRef    `json:"projectType"`
			Creator     *UserSummary `json:"creator"`
		}
		_ = json.Unmarshal(env.Data, &d)
		typeName := "未分类"
		if d.ProjectType != nil && d.ProjectType.Name != "" {
			typeName = d.ProjectType.Name
		}
		creator := d.Creator
		if creator == nil {
			creator = env.Actor
		}
		return fmt.Sprintf("%s 新建了%s企划「%s」（企划 ID：%s）", formatUser(creator, "未知用户"), typeName, d.Title, d.ProjectID)

	case "item.created":
		var d struct {
			Project      *ProjectSummary `json:"project"`
			ItemID       string          `json:"itemId"`
			Title        string          `json:"title"`
			TaskTemplate *NamedRef       `json:"taskTemplate"`
			Creator      *UserSummary    `json:"creator"`
		}
		_ = json.Unmarshal(env.Data, &d)
		projectTitle := "未知企划"
		if d.Project != nil && d.Project.Title != "" {
			projectTitle = d.Project.Title
		}
		templateName := "默认流程"
		if d.TaskTemplate != nil && d.TaskTemplate.Name != "" {
			templateName = d.TaskTemplate.Name
		}
		creator := d.Creator
		if creator == nil {
			creator = env.Actor
		}
		return fmt.Sprintf("%s 在企划「%s」下新建了项目「%s」（流程模板：%s，项目 ID：%s）",
			formatUser(creator, "未知用户"), projectTitle, d.Title, templateName, d.ItemID)

	case "item.completed":
		var d struct {
			Project     *ProjectSummary `json:"project"`
			Item        *ItemSummary    `json:"item"`
			CompletedAt string          `json:"completedAt"`
		}
		_ = json.Unmarshal(env.Data, &d)
		return fmt.Sprintf("%s 已全部完成（完成时间：%s）", formatProjectItem(d.Project, d.Item), d.CompletedAt)

	case "task.claimed":
		var d struct {
			Project  *ProjectSummary `json:"project"`
			Item     *ItemSummary    `json:"item"`
			NodeName string          `json:"nodeName"`
			Revision int             `json:"revision"`
			Assignee *UserSummary    `json:"assignee"`
		}
		_ = json.Unmarshal(env.Data, &d)
		assignee := d.Assignee
		if assignee == nil {
			assignee = env.Actor
		}
		return fmt.Sprintf("%s 认领了 %s 的「%s」节点（第 %d 版）",
			formatUser(assignee, "未知用户"), formatProjectItem(d.Project, d.Item), d.NodeName, d.Revision)

	case "task.abandoned":
		var d struct {
			Project          *ProjectSummary `json:"project"`
			Item             *ItemSummary    `json:"item"`
			NodeName         string          `json:"nodeName"`
			Revision         int             `json:"revision"`
			PreviousAssignee *UserSummary    `json:"previousAssignee"`
		}
		_ = json.Unmarshal(env.Data, &d)
		prev := d.PreviousAssignee
		if prev == nil {
			prev = env.Actor
		}
		return fmt.Sprintf("%s 放弃了 %s 的「%s」节点（第 %d 版）",
			formatUser(prev, "未知用户"), formatProjectItem(d.Project, d.Item), d.NodeName, d.Revision)

	case "task.submitted":
		var d struct {
			Project       *ProjectSummary `json:"project"`
			Item          *ItemSummary    `json:"item"`
			NodeName      string          `json:"nodeName"`
			Revision      int             `json:"revision"`
			SubmissionID  string          `json:"submissionId"`
			IsProxySubmit bool            `json:"isProxySubmit"`
		}
		_ = json.Unmarshal(env.Data, &d)
		mode := "提交"
		if d.IsProxySubmit {
			mode = "代理提交"
		}
		return fmt.Sprintf("%s %s了 %s 的「%s」节点（第 %d 版，提交 ID：%s）",
			formatUser(env.Actor, "未知用户"), mode, formatProjectItem(d.Project, d.Item), d.NodeName, d.Revision, d.SubmissionID)

	case "task.unlocked":
		var d struct {
			Project *ProjectSummary `json:"project"`
			Item    *ItemSummary    `json:"item"`
			Tasks   []struct {
				NodeName string       `json:"nodeName"`
				Assignee *UserSummary `json:"assignee"`
			} `json:"tasks"`
			UnlockedAt string `json:"unlockedAt"`
		}
		_ = json.Unmarshal(env.Data, &d)
		parts := make([]string, 0, len(d.Tasks))
		for _, t := range d.Tasks {
			owner := "待认领"
			if t.Assignee != nil {
				owner = formatUser(t.Assignee, "待认领")
			}
			parts = append(parts, fmt.Sprintf("「%s」(%s)", t.NodeName, owner))
		}
		taskDesc := "无"
		if len(parts) > 0 {
			taskDesc = strings.Join(parts, "、")
		}
		return fmt.Sprintf("%s 解锁了 %d 个新任务：%s（解锁时间：%s）",
			formatProjectItem(d.Project, d.Item), len(d.Tasks), taskDesc, d.UnlockedAt)

	case "task.rejected":
		var d struct {
			Project       *ProjectSummary `json:"project"`
			Item          *ItemSummary    `json:"item"`
			NodeName      string          `json:"nodeName"`
			Revision      int             `json:"revision"`
			Assignee      *UserSummary    `json:"assignee"`
			ReviewComment string          `json:"reviewComment"`
		}
		_ = json.Unmarshal(env.Data, &d)
		comment := ""
		if d.ReviewComment != "" {
			comment = fmt.Sprintf("，驳回意见：「%s」", d.ReviewComment)
		}
		return fmt.Sprintf("%s 驳回了 %s 的「%s」节点（第 %d 版，原负责人：%s）%s",
			formatUser(env.Actor, "审核人"), formatProjectItem(d.Project, d.Item), d.NodeName, d.Revision, formatUser(d.Assignee, "未知用户"), comment)

	case "member.join_applied":
		var d struct {
			ApplicationID   string `json:"applicationId"`
			ApplicationType string `json:"applicationType"`
			Username        string `json:"username"`
			Nickname        string `json:"nickname"`
		}
		_ = json.Unmarshal(env.Data, &d)
		typeLabel := d.ApplicationType
		switch d.ApplicationType {
		case "register":
			typeLabel = "邀请码注册"
		case "join":
			typeLabel = "登录用户申请加入"
		}
		return fmt.Sprintf("收到新的加入组织申请（%s）：%s（用户名：%s，申请 ID：%s）",
			typeLabel, d.Nickname, d.Username, d.ApplicationID)

	case "deletion.requested":
		var d struct {
			TargetType  string          `json:"targetType"`
			Project     *ProjectSummary `json:"project"`
			TargetTitle string          `json:"targetTitle"`
			Reason      string          `json:"reason"`
			Requester   *UserSummary    `json:"requester"`
		}
		_ = json.Unmarshal(env.Data, &d)
		requester := d.Requester
		if requester == nil {
			requester = env.Actor
		}
		targetLabel := d.TargetType
		switch d.TargetType {
		case "project":
			targetLabel = "企划"
		case "item":
			targetLabel = "项目"
		}
		projectTitle := "未知企划"
		if d.Project != nil && d.Project.Title != "" {
			projectTitle = d.Project.Title
		}
		reason := ""
		if d.Reason != "" {
			reason = fmt.Sprintf("，原因：「%s」", d.Reason)
		}
		return fmt.Sprintf("%s 申请删除%s「%s」（所属企划：%s）%s",
			formatUser(requester, "未知用户"), targetLabel, d.TargetTitle, projectTitle, reason)

	default:
		return fmt.Sprintf("收到事件 %s（eventId=%s，orgId=%s）", eventType, env.EventID, env.OrgID)
	}
}

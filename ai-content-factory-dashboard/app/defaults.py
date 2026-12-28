"""Default settings, agent definitions and workflow stage definitions."""
from __future__ import annotations

CATEGORIES = ["AI & Artificial Intelligence", "Future Technology", "Technology Facts",
              "Tech Discoveries", "Emerging Innovations"]

DEFAULT_SETTINGS: dict[str, dict] = {
    "general": {"app_name": "AI Content Factory", "currency": "USD", "owner_name": ""},
    "brand": {
        "channel_name": "", "handle": "",
        "brand_voice": "Confident, curious and clear. Simple Urdu (اردو) that a 16–35 year old understands. "
                       "Explains complex technology with everyday examples. Never sensational, never misleading.",
        "signature_outro": "", "primary_color": "#8b5cf6", "secondary_color": "#3b82f6",
    },
    "content": {
        "categories": CATEGORIES,
        "audience": "Urdu-speaking audience in Pakistan, India and the diaspora, aged 16–35, interested in technology",
        "tone": "Educational, exciting, trustworthy",
        "avoid": ["Unverified claims", "Clickbait that the video does not deliver", "Copyrighted footage without licence"],
        "videos_per_day": 1,
    },
    "language": {"primary": "ur", "secondary": "en", "captions_rtl": True, "script_style": "Simple conversational Urdu"},
    "video": {
        "width": 1080, "height": 1920, "fps": 30, "min_seconds": 30, "max_seconds": 60,
        "caption_font": "Noto Nastaliq Urdu", "caption_font_size": 62, "caption_margin_v": 360,
        "music_volume": 0.12, "transition": "fade", "transition_seconds": 0.4, "crf": 20, "preset": "medium", "ffmpeg_threads": 4,
    },
    "research": {
        "keywords": ["artificial intelligence", "AI", "future technology", "robotics", "space technology",
                     "quantum computing", "new invention", "tech discovery"],
        "audience": "Urdu speakers 16–35", "region": "PK", "language": "ur",
        "hashtags": ["#AI", "#Technology", "#FutureTech", "#UrduTech", "#TechFacts"],
        "exclude_keywords": ["election", "trump", "biden", "republican", "democrat", "war", "politics", "lawsuit",
                             "stock price", "layoffs"],
        "frequency": "daily", "duration_minutes": 30, "topics_to_return": 5, "max_items_per_feed": 15,
        "freshness_days": 7,
        "categories": CATEGORIES,
        "modules": {"ai_news": True, "tech_news": True, "emerging": True, "youtube": True,
                    "tiktok": True, "instagram": True},
        "rss_feeds": {
            "ai_news": ["https://techcrunch.com/category/artificial-intelligence/feed/",
                        "https://www.theverge.com/rss/ai-artificial-intelligence/index.xml",
                        "https://news.mit.edu/rss/topic/artificial-intelligence2"],
            "tech_news": ["https://feeds.arstechnica.com/arstechnica/technology-lab",
                          "https://www.theverge.com/rss/index.xml"],
            "emerging": ["https://www.sciencedaily.com/rss/computers_math/artificial_intelligence.xml",
                         "https://spectrum.ieee.org/feeds/feed.rss",
                         "https://www.newscientist.com/subject/technology/feed/"],
        },
    },
    "schedule": {
        "automation_enabled": False,   # paused until you turn it on
        "research_time": "09:00", "production_time": "10:00",
        "daily_video_target": 1, "run_days": [0, 1, 2, 3, 4, 5, 6],
    },
    "llm": {
        "provider": "auto",            # auto | claude_code | anthropic_api | none
        "claude_code_path": "",        # leave blank to find `claude` on PATH
        "claude_code_model": "",       # blank = Claude Code's own default
        "api_model": "claude-opus-5-6",
        "effort": "medium", "timeout_seconds": 240, "allow_web_search": False,
    },
    "subscriptions": {"renewal_reminder_days": 7},
    "storage": {"keep_intermediate_files": True},
    "backup": {"auto_backup_daily": True, "keep_last": 14},
    "integrations": {
        "youtube": {"api_key": "", "channel_id": ""},
        "tiktok": {"status": "not_connected"},
        "instagram": {"status": "not_connected"},
        "voice": {"provider": "manual", "command": ""},
    },
}

SECRET_PATHS = [("integrations", "youtube", "api_key")]

PLATFORMS = ["tiktok", "youtube", "instagram"]

AGENTS = [
    {
        "key": "orchestrator", "name": "Master Orchestrator", "role": "Coordinator",
        "description": "Owns the production pipeline. Creates productions, assigns each stage to the right agent, "
                       "passes structured outputs between agents, opens approval gates and advances the workflow.",
        "instructions": "Coordinate the agents in this order: Research → Topic Selection (user) → Fact Check → Script → "
                        "Script Approval (user) → Visual Plan (+ user approval) → Assets → Voice → Edit → QC → Preview → "
                        "Final Approval (user) → Publishing Prep (+ user approval). Never skip an approval stage.",
    },
    {
        "key": "research", "name": "Research Agent", "role": "Trend discovery",
        "description": "Collects recent AI and technology stories from configured public RSS feeds, the YouTube Data API "
                       "(when connected) and your manual TikTok/Instagram links, then scores and ranks them.",
        "instructions": "Score each item 0–10 for relevance, recency, audience interest, content potential, evidence "
                        "and originality. Return the best ideas with source links and a short explanation.",
    },
    {
        "key": "fact_checker", "name": "Fact Checker Agent", "role": "Verification",
        "description": "Checks the selected topic and its claims against the source material before any script is written.",
        "instructions": "List every factual claim, mark it verified / unverified / false with the supporting source. "
                        "Reject the topic if the core claim cannot be supported. Be strict.",
    },
    {
        "key": "script_writer", "name": "Script Writer Agent", "role": "Urdu scriptwriting",
        "description": "Writes a 30–60 second vertical-video script in simple Urdu with a strong hook, scene-by-scene "
                       "narration and on-screen text.",
        "instructions": "Hook in the first 2 seconds. 110–150 Urdu words for ~45 s. Only use verified facts. End with a "
                        "question or call to follow. Return JSON with hook, scenes[{narration, on_screen_text}], cta.",
    },
    {
        "key": "visual_director", "name": "Visual Director Agent", "role": "Visual planning",
        "description": "Turns the approved script into a shot list: real footage per scene, licence-safe sources, "
                       "typography and motion notes. Also checks collected assets.",
        "instructions": "Prefer real, relevant footage (Pexels, Pixabay, NASA, official press kits). No generic AI imagery. "
                        "Each scene: duration, shot description, search terms, suggested source, expected file name.",
    },
    {
        "key": "video_editor", "name": "Video Editor Agent", "role": "Voice + editing",
        "description": "Prepares the voiceover and renders the 1080×1920 30 fps video with FFmpeg: footage, transitions, "
                       "Urdu RTL captions, voiceover and licensed music.",
        "instructions": "Render sequentially, one job at a time. Never render before the script and visual plan are approved.",
    },
    {
        "key": "quality_control", "name": "Quality Control Agent", "role": "Technical + editorial QC",
        "description": "Probes the rendered file (resolution, fps, duration, audio, size) and reviews script quality.",
        "instructions": "Fail the video if it is not 1080×1920, not 30 fps, outside 30–60 s, or has no audio.",
    },
    {
        "key": "seo_manager", "name": "SEO Manager Agent", "role": "Publishing preparation",
        "description": "Writes platform-specific titles, captions, hashtags and descriptions for TikTok, YouTube Shorts "
                       "and Instagram Reels. Does not publish anything.",
        "instructions": "Urdu-first titles with an English keyword. TikTok: short caption + 3–5 hashtags. YouTube: title "
                        "< 70 chars, description with sources, #Shorts. Instagram: caption + 5–10 hashtags.",
    },
]

# Workflow stages. kind: agent (runs an agent job), approval (waits for you), system (automatic check)
# gate: an agent stage that also needs your approval before the workflow moves on.
STAGES = [
    {"key": "research", "name": "Research", "kind": "agent", "agent": "research"},
    {"key": "topic_selection", "name": "Topic Selection", "kind": "approval", "approval_kind": "topic"},
    {"key": "fact_check", "name": "Fact Checking", "kind": "agent", "agent": "fact_checker"},
    {"key": "script_writing", "name": "Script Writing", "kind": "agent", "agent": "script_writer"},
    {"key": "script_approval", "name": "Script Approval", "kind": "approval", "approval_kind": "script"},
    {"key": "visual_planning", "name": "Visual Planning", "kind": "agent", "agent": "visual_director", "gate": "visual_plan"},
    {"key": "asset_collection", "name": "Asset Collection", "kind": "agent", "agent": "visual_director"},
    {"key": "voice_generation", "name": "Voice Generation", "kind": "agent", "agent": "video_editor"},
    {"key": "video_editing", "name": "Video Editing", "kind": "agent", "agent": "video_editor"},
    {"key": "quality_control", "name": "Quality Control", "kind": "agent", "agent": "quality_control"},
    {"key": "final_preview", "name": "Final Video Preview", "kind": "system"},
    {"key": "user_approval", "name": "User Approval", "kind": "approval", "approval_kind": "final_video"},
    {"key": "publishing_prep", "name": "Publishing Preparation", "kind": "agent", "agent": "seo_manager", "gate": "publishing"},
]

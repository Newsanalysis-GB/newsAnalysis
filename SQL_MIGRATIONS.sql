-- News Analysis Database Schema
-- Run these queries in Supabase SQL Editor

-- Create ENUM types for status tracking
CREATE TYPE transcript_status AS ENUM ('pending', 'fetched', 'failed');
-- 'skipped_over_cap': video cleared all filters but the day's MAX_VIDEOS_PER_CHANNEL_PER_DAY
-- cap was already hit; kept distinct from 'failed' so it isn't confused with a real error.
CREATE TYPE analysis_status AS ENUM ('pending', 'completed', 'failed', 'skipped_over_cap');

-- Create channels table
CREATE TABLE channels (
  id SERIAL PRIMARY KEY,
  channel_id VARCHAR(255) UNIQUE NOT NULL,
  channel_name VARCHAR(255) NOT NULL,
  channel_url VARCHAR(255),
  created_at TIMESTAMP DEFAULT NOW(),
  updated_at TIMESTAMP DEFAULT NOW()
);

-- Create channel_runs table (tracker)
CREATE TABLE channel_runs (
  id SERIAL PRIMARY KEY,
  channel_id VARCHAR(255) NOT NULL REFERENCES channels(channel_id),
  last_processed_date DATE,
  created_at TIMESTAMP DEFAULT NOW(),
  updated_at TIMESTAMP DEFAULT NOW(),
  UNIQUE(channel_id)
);

-- Create videos table with status tracking
CREATE TABLE videos (
  id SERIAL PRIMARY KEY,
  channel_id VARCHAR(255) NOT NULL REFERENCES channels(channel_id),
  youtube_id VARCHAR(255) UNIQUE NOT NULL,
  title VARCHAR(255),
  description TEXT,
  duration_seconds INT,
  upload_date TIMESTAMP,
  youtube_url VARCHAR(255),
  is_political BOOLEAN DEFAULT NULL,
  transcript_status transcript_status DEFAULT 'pending',
  transcript_error_message TEXT,
  transcript_retry_count INT DEFAULT 0,
  analysis_status analysis_status DEFAULT 'pending',
  analysis_error_message TEXT,
  analysis_retry_count INT DEFAULT 0,
  created_at TIMESTAMP DEFAULT NOW(),
  updated_at TIMESTAMP DEFAULT NOW()
);

CREATE INDEX idx_videos_channel ON videos(channel_id);
CREATE INDEX idx_videos_political ON videos(is_political);
CREATE INDEX idx_videos_upload ON videos(upload_date);
CREATE INDEX idx_videos_transcript_status ON videos(transcript_status);
CREATE INDEX idx_videos_analysis_status ON videos(analysis_status);
-- Matches the pipeline's actual hot-path query: "completed videos for this channel, newest first"
CREATE INDEX idx_videos_channel_status_upload ON videos(channel_id, analysis_status, upload_date DESC);

-- Create transcripts table
CREATE TABLE transcripts (
  id SERIAL PRIMARY KEY,
  video_id INT NOT NULL REFERENCES videos(id),
  transcript_text TEXT,
  source VARCHAR(50),
  created_at TIMESTAMP DEFAULT NOW(),
  UNIQUE(video_id)
);

-- Create analyses table
CREATE TABLE analyses (
  id SERIAL PRIMARY KEY,
  video_id INT NOT NULL REFERENCES videos(id),
  claims JSONB,
  toxicity_score FLOAT,
  toxicity_label VARCHAR(50),
  bias_score FLOAT,
  bias_type VARCHAR(100),
  manipulation_score FLOAT,
  manipulation_indicators TEXT,
  manipulation_tags JSONB DEFAULT '[]',
  separatist_angle BOOLEAN,
  headline_misleading VARCHAR(20),
  framing TEXT,
  topics JSONB DEFAULT '[]',
  notable_quotes JSONB DEFAULT '[]',
  inflammatory_language BOOLEAN,
  misinformation_potential VARCHAR(50),
  sentiment VARCHAR(50),
  summary TEXT,
  -- Which prompt text + model produced this row, e.g. "analysis_prompt_v2+gemini-3.6-flash".
  -- Without this, re-tuning the prompt later makes historical rows impossible to compare fairly.
  prompt_version VARCHAR(100),
  created_at TIMESTAMP DEFAULT NOW(),
  updated_at TIMESTAMP DEFAULT NOW(),
  UNIQUE(video_id)
);

-- Insert the 3 channels with VERIFIED YouTube channel IDs (2026-09-20: the IDs previously
-- here were wrong — "Aaj Tak"'s pointed at India Today, "Republic Bharat"'s pointed at a
-- dead archive channel, and "Zee News"'s didn't resolve at all. Re-verified against each
-- channel's real @handle via the YouTube Data API before writing these in.)
INSERT INTO channels (channel_id, channel_name, channel_url) VALUES
  ('UC7wXt18f2iA3EDXeqAVuKng', 'Republic Bharat', 'https://www.youtube.com/@RepublicBharat'),
  ('UCt4t-jeY85JegMlZ-E5UWtA', 'Aaj Tak', 'https://www.youtube.com/@aajtak'),
  ('UCIvaYmXn910QMdemBG3v1pQ', 'Zee News', 'https://www.youtube.com/@ZeeNews')
ON CONFLICT (channel_id) DO NOTHING;

-- Initialize channel_runs for each channel
INSERT INTO channel_runs (channel_id, last_processed_date)
SELECT channel_id, NULL FROM channels
ON CONFLICT (channel_id) DO NOTHING;

-- ============================================================================
-- MIGRATION for a DB where the ORIGINAL (pre-review) version of this file was
-- already run against Supabase. Run this block once against that existing DB
-- instead of re-running everything above (the CREATE TABLE/TYPE statements
-- above will fail with "already exists" on it).
-- ============================================================================

-- 1. Correct the 3 wrong channel IDs (see comment above the INSERT for why).
--    Safe to run even with no video data yet — delete + reinsert avoids the
--    FK-ordering issue of updating a referenced column in place.
DELETE FROM channel_runs WHERE channel_id IN
  ('UCilbgr035NJ7BIkVPMeLyWA','UCYPvAwZP8pZhSMW8qs7cVCw','UCS4dIuz0IW4r-ZoUWXWQ5Eg');
DELETE FROM channels WHERE channel_id IN
  ('UCilbgr035NJ7BIkVPMeLyWA','UCYPvAwZP8pZhSMW8qs7cVCw','UCS4dIuz0IW4r-ZoUWXWQ5Eg');
INSERT INTO channels (channel_id, channel_name, channel_url) VALUES
  ('UC7wXt18f2iA3EDXeqAVuKng', 'Republic Bharat', 'https://www.youtube.com/@RepublicBharat'),
  ('UCt4t-jeY85JegMlZ-E5UWtA', 'Aaj Tak', 'https://www.youtube.com/@aajtak'),
  ('UCIvaYmXn910QMdemBG3v1pQ', 'Zee News', 'https://www.youtube.com/@ZeeNews')
ON CONFLICT (channel_id) DO NOTHING;
INSERT INTO channel_runs (channel_id, last_processed_date)
SELECT channel_id, NULL FROM channels
WHERE channel_id IN ('UC7wXt18f2iA3EDXeqAVuKng','UCt4t-jeY85JegMlZ-E5UWtA','UCIvaYmXn910QMdemBG3v1pQ')
ON CONFLICT (channel_id) DO NOTHING;

-- 2. Add the new enum value, retry counters, and prompt_version column.
ALTER TYPE analysis_status ADD VALUE IF NOT EXISTS 'skipped_over_cap';
ALTER TABLE videos ADD COLUMN IF NOT EXISTS transcript_retry_count INT DEFAULT 0;
ALTER TABLE videos ADD COLUMN IF NOT EXISTS analysis_retry_count INT DEFAULT 0;
ALTER TABLE analyses ADD COLUMN IF NOT EXISTS inflammatory_language BOOLEAN;
ALTER TABLE analyses ADD COLUMN IF NOT EXISTS misinformation_potential VARCHAR(50);
ALTER TABLE analyses ADD COLUMN IF NOT EXISTS prompt_version VARCHAR(100);

-- 3. Composite index matching the actual hot-path API query.
CREATE INDEX IF NOT EXISTS idx_videos_channel_status_upload
  ON videos(channel_id, analysis_status, upload_date DESC);

-- 4. Analysis v2 fields (structured claims stay in claims JSONB; extra columns for API/UI).
ALTER TABLE analyses ADD COLUMN IF NOT EXISTS manipulation_tags JSONB DEFAULT '[]';
ALTER TABLE analyses ADD COLUMN IF NOT EXISTS headline_misleading VARCHAR(20);
ALTER TABLE analyses ADD COLUMN IF NOT EXISTS framing TEXT;
ALTER TABLE analyses ADD COLUMN IF NOT EXISTS topics JSONB DEFAULT '[]';
ALTER TABLE analyses ADD COLUMN IF NOT EXISTS notable_quotes JSONB DEFAULT '[]';

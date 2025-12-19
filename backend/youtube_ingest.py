"""
YouTube Video Transcript Ingestion Module

Fetches transcripts from YouTube videos and processes them for RAG.
Uses youtube-transcript-api to retrieve captions/subtitles.
"""

import re
from typing import Dict, Any, List
from youtube_transcript_api import YouTubeTranscriptApi
from youtube_transcript_api._errors import TranscriptsDisabled, NoTranscriptFound


def extract_video_id(url: str) -> str:
    """
    Extract YouTube video ID from various URL formats.
    
    Supports:
    - https://www.youtube.com/watch?v=VIDEO_ID
    - https://youtu.be/VIDEO_ID
    - https://www.youtube.com/embed/VIDEO_ID
    
    Args:
        url: YouTube video URL
    
    Returns:
        Video ID string
    
    Raises:
        ValueError: If URL format is invalid
    """
    patterns = [
        r'(?:youtube\.com\/watch\?v=|youtu\.be\/|youtube\.com\/embed\/)([^&\n?#]+)',
        r'youtube\.com\/watch\?.*v=([^&\n?#]+)'
    ]
    
    for pattern in patterns:
        match = re.search(pattern, url)
        if match:
            return match.group(1)
    
    raise ValueError(f"Could not extract video ID from URL: {url}")


def format_timestamp(seconds: float) -> str:
    """
    Convert seconds to mm:ss format.
    
    Args:
        seconds: Time in seconds
    
    Returns:
        Formatted timestamp string (e.g., "05:32")
    """
    minutes = int(seconds // 60)
    secs = int(seconds % 60)
    return f"{minutes:02d}:{secs:02d}"


def fetch_transcript(video_id: str) -> List[Dict[str, Any]]:
    """
    Fetch transcript for a YouTube video.
    
    Args:
        video_id: YouTube video ID
    
    Returns:
        List of transcript segments with 'text', 'start', 'duration'
    
    Raises:
        TranscriptsDisabled: If transcripts are disabled for the video
        NoTranscriptFound: If no transcript is available
    """
    try:
        # youtube-transcript-api v1.2.3+ uses fetch() method on instance
        api = YouTubeTranscriptApi()
        transcript = api.fetch(video_id)
        
        # Convert FetchedTranscriptSnippet objects to dicts
        return [{'text': seg.text, 'start': seg.start, 'duration': seg.duration} for seg in transcript]
    except TranscriptsDisabled:
        raise ValueError(f"Transcripts are disabled for video {video_id}")
    except NoTranscriptFound:
        raise ValueError(f"No transcript found for video {video_id}")
    except Exception as e:
        raise ValueError(f"Failed to fetch transcript: {str(e)}")


def process_transcript(
    transcript: List[Dict[str, Any]], 
    video_url: str,
    site_id: str
) -> List[Dict[str, Any]]:
    """
    Process raw transcript into chunks with metadata.
    
    Each chunk contains:
    - text: The transcript text
    - metadata: source_type, source_url, timestamp, site_id
    
    Args:
        transcript: Raw transcript from youtube-transcript-api
        video_url: Original YouTube video URL
        site_id: Site identifier
    
    Returns:
        List of processed chunks with metadata
    """
    chunks = []
    
    for segment in transcript:
        text = segment['text'].strip()
        start_time = segment['start']
        
        # Skip empty segments
        if not text:
            continue
        
        timestamp = format_timestamp(start_time)
        
        chunk = {
            'text': text,
            'metadata': {
                'source_type': 'youtube',
                'source_url': video_url,
                'timestamp': timestamp,
                'site_id': site_id,
                'start_seconds': start_time  # Keep for potential future use
            }
        }
        
        chunks.append(chunk)
    
    return chunks


def ingest_youtube_video(video_url: str, site_id: str) -> Dict[str, Any]:
    """
    Main ingestion function for YouTube videos.
    
    Steps:
    1. Extract video ID from URL
    2. Fetch transcript using youtube-transcript-api
    3. Process transcript into chunks with metadata
    
    Args:
        video_url: YouTube video URL
        site_id: Site identifier
    
    Returns:
        Dict containing:
        - chunks: List of processed chunks ready for embedding
        - segments_count: Number of transcript segments
        - video_id: Extracted video ID
    
    Raises:
        ValueError: If video ID extraction or transcript fetch fails
    """
    # Extract video ID
    video_id = extract_video_id(video_url)
    
    # Fetch transcript
    transcript = fetch_transcript(video_id)
    
    # Process transcript into chunks
    chunks = process_transcript(transcript, video_url, site_id)
    
    return {
        'chunks': chunks,
        'segments_count': len(chunks),
        'video_id': video_id,
        'source_url': video_url
    }

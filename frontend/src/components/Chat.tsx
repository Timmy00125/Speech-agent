import { useState, useRef, useEffect, useCallback } from 'react';
import { api } from '../api/client.js';
import type { TextResponse } from '../api/client.js';

interface Message {
  role: 'user' | 'model';
  content: string;
  timestamp: string;
  audioUrl?: string;
}

interface AudioState {
  url: string;
  playing: boolean;
  currentTime: number;
  duration: number;
}

function base64ToAudioUrl(base64: string, mimeType: string): string {
  const byteChars = atob(base64);
  const byteNums = new Array(byteChars.length);
  for (let i = 0; i < byteChars.length; i++) {
    byteNums[i] = byteChars.charCodeAt(i);
  }
  const byteArr = new Uint8Array(byteNums);
  const blob = new Blob([byteArr], { type: mimeType });
  return URL.createObjectURL(blob);
}

function formatTime(seconds: number): string {
  if (!isFinite(seconds) || seconds < 0) return '0:00';
  const m = Math.floor(seconds / 60);
  const s = Math.floor(seconds % 60);
  return `${m}:${s.toString().padStart(2, '0')}`;
}

export default function Chat() {
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState('');
  const [sessionId, setSessionId] = useState<string>(() => crypto.randomUUID());
  const [loading, setLoading] = useState(false);
  const [recording, setRecording] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [audioState, setAudioState] = useState<AudioState | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const bottomRef = useRef<HTMLDivElement | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const animFrameRef = useRef<number>(0);

  const scrollToBottom = useCallback(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, []);

  useEffect(() => {
    scrollToBottom();
  }, [messages, scrollToBottom]);

  useEffect(() => {
    return () => {
      if (animFrameRef.current) cancelAnimationFrame(animFrameRef.current);
      if (audioRef.current) {
        audioRef.current.pause();
        audioRef.current.src = '';
      }
    };
  }, []);

  const appendMessage = (role: 'user' | 'model', content: string, audioUrl?: string) => {
    setMessages((prev) => [
      ...prev,
      { role, content, timestamp: new Date().toISOString(), audioUrl },
    ]);
  };

  const updateProgress = useCallback(() => {
    if (!audioRef.current) return;
    setAudioState((prev) =>
      prev
        ? { ...prev, currentTime: audioRef.current!.currentTime, duration: audioRef.current!.duration || 0 }
        : prev,
    );
    if (audioRef.current && !audioRef.current.paused) {
      animFrameRef.current = requestAnimationFrame(updateProgress);
    }
  }, []);

  const toggleAudio = (url: string) => {
    if (audioRef.current && audioState?.url === url) {
      if (audioState.playing) {
        audioRef.current.pause();
        setAudioState((prev) => (prev ? { ...prev, playing: false } : prev));
        return;
      }
      audioRef.current.play();
      setAudioState((prev) => (prev ? { ...prev, playing: true } : prev));
      animFrameRef.current = requestAnimationFrame(updateProgress);
      return;
    }

    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.src = '';
    }

    const audio = new Audio(url);
    audioRef.current = audio;

    audio.addEventListener('loadedmetadata', () => {
      setAudioState({ url, playing: true, currentTime: 0, duration: audio.duration || 0 });
    });

    audio.addEventListener('ended', () => {
      setAudioState((prev) => (prev && prev.url === url ? { ...prev, playing: false, currentTime: 0 } : prev));
      audioRef.current = null;
    });

    audio.play().then(() => {
      animFrameRef.current = requestAnimationFrame(updateProgress);
    }).catch((err) => {
      console.warn('Auto-play blocked or failed:', err);
    });
  };

  const seekAudio = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!audioRef.current || !audioState) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    audioRef.current.currentTime = ratio * audioRef.current.duration;
    setAudioState((prev) => (prev ? { ...prev, currentTime: audioRef.current!.currentTime } : prev));
  };

  const handleSend = async () => {
    if (!input.trim() || loading) return;
    const text = input.trim();
    setInput('');
    appendMessage('user', text);
    setLoading(true);
    setError(null);
    try {
      const res: TextResponse = await api.sendText({ text, sessionId });
      setSessionId(res.sessionId);
      const audioUrl = res.audioBase64 && res.mimeType
        ? base64ToAudioUrl(res.audioBase64, res.mimeType)
        : undefined;
      appendMessage('model', res.text, audioUrl);
      if (audioUrl) {
        toggleAudio(audioUrl);
      }
    } catch (err: any) {
      setError(err.message || 'Failed to send message');
    } finally {
      setLoading(false);
    }
  };

  const startRecording = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mimeType = MediaRecorder.isTypeSupported('audio/webm')
        ? 'audio/webm'
        : 'audio/mp4';
      const recorder = new MediaRecorder(stream, { mimeType });
      mediaRecorderRef.current = recorder;
      chunksRef.current = [];

      recorder.ondataavailable = (e) => {
        if (e.data.size > 0) chunksRef.current.push(e.data);
      };

      recorder.onstop = async () => {
        const blob = new Blob(chunksRef.current, { type: mimeType });
        const reader = new FileReader();
        reader.readAsDataURL(blob);
        reader.onloadend = async () => {
          const base64 = (reader.result as string).split(',')[1];
          setLoading(true);
          setError(null);
          try {
            const res: TextResponse = await api.sendVoice(base64, mimeType, sessionId);
            setSessionId(res.sessionId);
            const audioUrl = res.audioBase64 && res.mimeType
              ? base64ToAudioUrl(res.audioBase64, res.mimeType)
              : undefined;
            appendMessage('model', res.text, audioUrl);
            if (audioUrl) {
              toggleAudio(audioUrl);
            }
          } catch (err: any) {
            setError(err.message || 'Failed to process voice');
          } finally {
            setLoading(false);
          }
        };
        stream.getTracks().forEach((t) => t.stop());
      };

      recorder.start();
      setRecording(true);
    } catch (err: any) {
      setError('Microphone access denied or not available');
    }
  };

  const stopRecording = () => {
    mediaRecorderRef.current?.stop();
    setRecording(false);
  };

  const clearSession = async () => {
    try {
      await api.deleteSession(sessionId);
    } catch {
      // ignore
    }
    setMessages([]);
    const newId = crypto.randomUUID();
    setSessionId(newId);
    setError(null);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  };

  return (
    <div className="chat-container">
      <div className="chat-header">
        <h2>Chat</h2>
        <button className="btn-secondary" onClick={clearSession}>
          New Session
        </button>
      </div>

      <div className="messages">
        {messages.length === 0 && (
          <div className="empty-state">
            <p>Send a message or record voice to start chatting with the AI agent.</p>
          </div>
        )}
        {messages.map((m, i) => {
          const isActive = m.audioUrl && audioState?.url === m.audioUrl;
          const isPlaying = isActive && audioState?.playing;
          const progress = isActive && audioState?.duration
            ? (audioState.currentTime / audioState.duration) * 100
            : 0;

          return (
            <div key={i} className={`message ${m.role}`}>
              <div className="bubble">
                <span className="bubble-text">{m.content}</span>
              </div>
              {m.role === 'model' && m.audioUrl && (
                <div className="audio-player">
                  <button
                    className={`audio-toggle ${isPlaying ? 'playing' : ''}`}
                    onClick={() => toggleAudio(m.audioUrl!)}
                    title={isPlaying ? 'Pause audio' : 'Play audio'}
                  >
                    {isPlaying ? (
                      <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor">
                        <rect x="6" y="4" width="4" height="16" rx="1" />
                        <rect x="14" y="4" width="4" height="16" rx="1" />
                      </svg>
                    ) : (
                      <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor">
                        <path d="M8 5v14l11-7z" />
                      </svg>
                    )}
                  </button>
                  <div className="audio-track" onClick={seekAudio}>
                    <div className="audio-track-bg">
                      <div className="audio-track-fill" style={{ width: `${progress}%` }} />
                    </div>
                  </div>
                  <span className="audio-time">
                    {isActive ? formatTime(audioState.currentTime) : '0:00'}
                  </span>
                </div>
              )}
              <span className="time">
                {new Date(m.timestamp).toLocaleTimeString()}
              </span>
            </div>
          );
        })}
        {loading && (
          <div className="message model">
            <div className="bubble typing">
              <span className="dot" />
              <span className="dot" />
              <span className="dot" />
            </div>
          </div>
        )}
        <div ref={bottomRef} />
      </div>

      {error && <div className="error-banner">{error}</div>}

      <div className="input-area">
        <input
          type="text"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={handleKeyDown}
          placeholder="Type a message..."
          disabled={loading}
        />
        <button
          className="btn-primary"
          onClick={handleSend}
          disabled={loading || !input.trim()}
        >
          Send
        </button>
        <button
          className={`record-btn ${recording ? 'recording' : ''}`}
          onClick={recording ? stopRecording : startRecording}
          disabled={loading}
          title={recording ? 'Stop recording' : 'Record voice'}
        >
          {recording ? '⏹' : '🎤'}
        </button>
      </div>
    </div>
  );
}

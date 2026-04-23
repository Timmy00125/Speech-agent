import { useState, useRef, useEffect, useCallback } from 'react';
import { api } from '../api/client.js';
import type { TextResponse } from '../api/client.js';

interface Message {
  role: 'user' | 'model';
  content: string;
  timestamp: string;
  audioUrl?: string;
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

export default function Chat() {
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState('');
  const [sessionId, setSessionId] = useState<string>(() => crypto.randomUUID());
  const [loading, setLoading] = useState(false);
  const [recording, setRecording] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const bottomRef = useRef<HTMLDivElement | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);

  const scrollToBottom = useCallback(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, []);

  useEffect(() => {
    scrollToBottom();
  }, [messages, scrollToBottom]);

  const appendMessage = (role: 'user' | 'model', content: string, audioUrl?: string) => {
    setMessages((prev) => [
      ...prev,
      { role, content, timestamp: new Date().toISOString(), audioUrl },
    ]);
  };

  const playAudio = (url: string) => {
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.currentTime = 0;
    }
    const audio = new Audio(url);
    audioRef.current = audio;
    audio.play().catch((err) => {
      console.warn('Auto-play blocked or failed:', err);
    });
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
        playAudio(audioUrl);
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
              playAudio(audioUrl);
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
        {messages.map((m, i) => (
          <div key={i} className={`message ${m.role}`}>
            <div className="bubble">
              {m.content}
              {m.role === 'model' && m.audioUrl && (
                <button
                  className="audio-play-btn"
                  onClick={() => playAudio(m.audioUrl!)}
                  title="Play audio"
                >
                  🔊
                </button>
              )}
            </div>
            <span className="time">
              {new Date(m.timestamp).toLocaleTimeString()}
            </span>
          </div>
        ))}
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

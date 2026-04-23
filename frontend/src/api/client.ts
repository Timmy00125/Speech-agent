const API_BASE = '/api';

export interface TextRequest {
  text: string;
  sessionId?: string;
  userId?: string;
  detectedLanguage?: string;
  generateAudio?: boolean;
}

export interface TextResponse {
  text: string;
  sessionId: string;
  status: 'completed' | 'awaiting_input' | 'error';
  audioBase64?: string;
  mimeType?: string;
  currentTask?: {
    id: string;
    type: string;
    description: string;
    status: string;
  };
}

export interface Task {
  id: string;
  userId: string;
  status: 'pending' | 'running' | 'completed' | 'failed' | 'awaiting_input';
  type: string;
  description: string;
  result?: string;
  error?: string;
  createdAt: string;
  updatedAt: string;
}

export interface SessionData {
  sessionId: string;
  userId?: string;
  conversationHistory: Array<{
    role: 'user' | 'model' | 'tool';
    content: string;
    timestamp: string;
  }>;
  currentTask?: Task;
  detectedLanguage?: string;
  lastActivity: string;
}

class ApiClient {
  private async request<T>(path: string, options?: RequestInit): Promise<T> {
    const res = await fetch(`${API_BASE}${path}`, {
      headers: {
        'Content-Type': 'application/json',
        'X-User-Id': 'frontend-user',
      },
      ...options,
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.error || `HTTP ${res.status}`);
    }
    return res.json();
  }

  sendText(body: TextRequest): Promise<TextResponse> {
    return this.request('/agent/text', {
      method: 'POST',
      body: JSON.stringify({ generateAudio: true, ...body }),
    });
  }

  getSession(sessionId: string): Promise<SessionData> {
    return this.request(`/agent/session/${sessionId}`);
  }

  deleteSession(sessionId: string): Promise<{ message: string }> {
    return this.request(`/agent/session/${sessionId}`, { method: 'DELETE' });
  }

  listTasks(): Promise<{ tasks: Task[] }> {
    return this.request('/tasks');
  }

  getTask(taskId: string): Promise<Task> {
    return this.request(`/tasks/${taskId}`);
  }

  createTask(type: string, description: string): Promise<Task> {
    return this.request('/tasks', {
      method: 'POST',
      body: JSON.stringify({ type, description }),
    });
  }

  updateTask(taskId: string, updates: Partial<Omit<Task, 'id'>>): Promise<Task> {
    return this.request(`/tasks/${taskId}`, {
      method: 'PATCH',
      body: JSON.stringify(updates),
    });
  }

  deleteTask(taskId: string): Promise<{ message: string }> {
    return this.request(`/tasks/${taskId}`, { method: 'DELETE' });
  }

  async sendVoice(audioBase64: string, mimeType = 'audio/webm', sessionId?: string): Promise<TextResponse> {
    const res = await fetch(`${API_BASE}/agent/voice`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-User-Id': 'frontend-user',
      },
      body: JSON.stringify({ audioBase64, mimeType, sessionId }),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.error || `HTTP ${res.status}`);
    }
    return res.json();
  }
}

export const api = new ApiClient();

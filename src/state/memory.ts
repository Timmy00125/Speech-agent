import { IStateManager } from '../types/index.js';

/**
 * In-Memory State Manager
 * Fallback implementation for development/testing when Redis is unavailable.
 */
export class MemoryStateManager implements IStateManager {
  private sessions = new Map<string, string>();
  private tasks = new Map<string, string>();
  private userTasks = new Map<string, Set<string>>();

  async getSession(sessionId: string) {
    const data = this.sessions.get(sessionId);
    return data ? JSON.parse(data) : null;
  }

  async setSession(sessionId: string, data: unknown) {
    this.sessions.set(sessionId, JSON.stringify(data));
  }

  async deleteSession(sessionId: string) {
    this.sessions.delete(sessionId);
  }

  async getTask(taskId: string) {
    const data = this.tasks.get(taskId);
    return data ? JSON.parse(data) : null;
  }

  async setTask(task: unknown) {
    const t = task as { id: string; userId?: string };
    this.tasks.set(t.id, JSON.stringify(task));
    if (t.userId) {
      if (!this.userTasks.has(t.userId)) {
        this.userTasks.set(t.userId, new Set());
      }
      this.userTasks.get(t.userId)!.add(t.id);
    }
  }

  async getUserTasks(userId: string) {
    const taskIds = this.userTasks.get(userId);
    if (!taskIds) return [];
    return Array.from(taskIds)
      .map((id) => {
        const data = this.tasks.get(id);
        return data ? JSON.parse(data) : null;
      })
      .filter(Boolean);
  }
}

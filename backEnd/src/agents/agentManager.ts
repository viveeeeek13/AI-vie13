import { createAgent } from "./createAgent";
import { Agent, AgentPlatform } from "./types";

export class AgentManager {
  private static instance: AgentManager;
  private agents = new Map<string, Agent>();
  private cleanupInterval: NodeJS.Timeout | null = null;

  private constructor() {
    // Start background cleanup for idle agents every 5 minutes
    this.cleanupInterval = setInterval(() => {
      this.cleanupIdleAgents();
    }, 5 * 60 * 1000);
  }

  public static getInstance(): AgentManager {
    if (!AgentManager.instance) {
      AgentManager.instance = new AgentManager();
    }
    return AgentManager.instance;
  }

  private getAgentKey(userId: string, channelId: string): string {
    return `${userId}:${channelId}`;
  }

  public async createOrGetAgent(
    userId: string,
    platform: AgentPlatform,
    channelType: string,
    channelId: string
  ): Promise<Agent> {
    const key = this.getAgentKey(userId, channelId);
    let agent = this.agents.get(key);

    if (agent) {
      console.log(`[AgentManager] Reusing active agent for user: ${userId}, channel: ${channelId}`);
      return agent;
    }

    console.log(`[AgentManager] Creating new agent for user: ${userId}, channel: ${channelId}, platform: ${platform}`);
    agent = await createAgent(userId, platform, channelType, channelId);
    await agent.init();
    
    this.agents.set(key, agent);
    return agent;
  }

  public async disposeAgent(userId: string, channelId: string): Promise<boolean> {
    const key = this.getAgentKey(userId, channelId);
    const agent = this.agents.get(key);

    if (!agent) {
      console.log(`[AgentManager] Agent not found for user: ${userId}, channel: ${channelId}`);
      return false;
    }

    console.log(`[AgentManager] Disposing agent for user: ${userId}, channel: ${channelId}`);
    try {
      await agent.dispose();
    } catch (e) {
      console.error(`[AgentManager] Error disposing agent for ${key}:`, e);
    }
    
    this.agents.delete(key);
    return true;
  }

  public getActiveAgents() {
    const list: Array<{
      userId: string;
      channelId: string;
      platform: string;
      lastInteraction: string;
    }> = [];

    this.agents.forEach((agent, key) => {
      const [userId, channelId] = key.split(":");
      list.push({
        userId,
        channelId,
        platform: agent.constructor.name, // e.g., 'OpenAIAgent'
        lastInteraction: new Date(agent.getLastInteraction()).toISOString(),
      });
    });

    return list;
  }

  private async cleanupIdleAgents() {
    const now = Date.now();
    const idleTimeout = 15 * 60 * 1000; // 15 minutes of inactivity

    for (const [key, agent] of this.agents.entries()) {
      if (now - agent.getLastInteraction() > idleTimeout) {
        console.log(`[AgentManager] Cleaning up idle agent: ${key}`);
        const [userId, channelId] = key.split(":");
        await this.disposeAgent(userId, channelId);
      }
    }
  }

  public async shutdown() {
    if (this.cleanupInterval) {
      clearInterval(this.cleanupInterval);
      this.cleanupInterval = null;
    }

    console.log("[AgentManager] Shutting down, disposing all agents...");
    const keys = Array.from(this.agents.keys());
    for (const key of keys) {
      const [userId, channelId] = key.split(":");
      await this.disposeAgent(userId, channelId);
    }
  }
}

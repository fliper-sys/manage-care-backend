import { Injectable, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import Redis from 'ioredis';

@Injectable()
export class RedisService implements OnModuleInit, OnModuleDestroy {
  private client: Redis;
  // private subscriber: Redis;

  constructor(private readonly configService: ConfigService) {
    this.client = new Redis({
      host: this.configService.get<string>('REDIS_HOST', '127.0.0.1'),
      port: this.configService.get<number>('REDIS_PORT', 6379),
      password: this.configService.get<string>('REDIS_PASSWORD', ''),
      maxRetriesPerRequest: null, // ✅ Required by BullMQ
    });

    this.client.on('error', (err) => {
      console.error('Redis error:', err);
    });
  }

  onModuleInit() {
    console.log('Redis client connected');
  }

  onModuleDestroy() {
    this.client.disconnect();
    console.log('Redis client disconnected');
  }

  async set(key: string, value: string, ttl?: number) {
    await this.client.set(key, value);
    if (ttl) await this.client.expire(key, ttl);
  }

  async get(key: string): Promise<string | null> {
    return this.client.get(key);
  }

  async del(key: string): Promise<number> {
    return this.client.del(key);
  }

  getClient(): Redis {
    return this.client;
  }

    // Store user-to-socketId mapping
  async setUserSocket(userId: number, socketId: string): Promise<void> {
    await this.client.watch(`user:${userId}:sockets`); 
    // console.log("sus", userId)
   

    const multi = this.client.multi();
     // user:123:sockets => ("socket1", "socket2", "socket3")
    multi.sadd(`user:${userId}:sockets`, socketId);
      // socket:socket1:user => "123"
    // socket:socket2:user => "123"
    multi.set(`socket:${socketId}:user`, userId);
    // user:1:status => "offline"
    multi.set(`user:${userId}:status`, 'online');
  
    const result = await multi.exec();
  
    if (!result) {
      console.log("Transaction failed: Data was modified by another process.");
    }
    }

    // Clean up when user disconnects
    async handleUserDisconnect(socketId: string): Promise<void> {
      const userId = await this.getSocketUser(socketId);
      
      if (!userId) return; // No user found for this socket
    
      // Start a transaction to remove the socket mappings
      const multi = this.client.multi();
      multi.srem(`user:${userId}:sockets`, socketId); // Remove socket from set
      multi.del(`socket:${socketId}:user`); // Delete socket-user mapping
    
      await multi.exec(); // Execute transaction
    
      // Check remaining sockets **before** modifying the status
      const remainingSockets = await this.client.scard(`user:${userId}:sockets`);
    
      if (remainingSockets === 0) {
        await this.client.set(`user:${userId}:status`, 'offline'); // Mark user as offline
      }
    }
    
  async isUserOnline(userId: string): Promise<boolean> {
      const count = await this.client.scard(`user:${userId}:sockets`);
      return count > 0;
    }
  
    // Get all socketIds for a given userId
  async getUserSockets(userId: number): Promise<string[]>  {
      return this.client.smembers(`user:${userId}:sockets`);
    }
  
    // Get userId for a given socketId
  async getSocketUser(socketId: string): Promise<string | null> {
      return this.client.get(`socket:${socketId}:user`);
    }
  
  
  // 🌟 Publish an event to other instances
  // async publish(channel: string, message: any) {
  //   await this.client.publish(channel, JSON.stringify(message));
  // }

  // 🌟 Subscribe to an event channel
  // async subscribe(channel: string, callback: (message: any) => void) {
  //   await this.subscriber.subscribe(channel);
  //   this.subscriber.on('message', (ch, message) => {
  //     if (ch === channel) {
  //       callback(JSON.parse(message));
  //     }
  //   });
  // }
}

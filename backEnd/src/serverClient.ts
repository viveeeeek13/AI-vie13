import { StreamChat } from "stream-chat";

export const apiKey = process.env.STREAM_API_KEY as string;
export const apiSecret = process.env.STREAM_API_SECRET as string;

export let serverClient: StreamChat | null = null;

if (!apiKey || !apiSecret) {
    console.warn("⚠️ STREAM_API_KEY and STREAM_API_SECRET are not defined. Stream Chat features will be disabled.");
} else {
    try {
        serverClient = new StreamChat(apiKey, apiSecret);
    } catch (e) {
        console.error("❌ Failed to initialize StreamChat:", e);
    }
}
import type { SupabaseClient } from "jsr:@supabase/supabase-js@2";

export type Room = {
  id: string;
  game_type: string;
  game_mode: string | null;
  status: string;
  bet_points: number | null;
  max_players: number | null;
  time_per_move: number | null;
  turn_started_at: string | null;
  current_turn: string | null;
  player1_id: string | null;
  player2_id: string | null;
  player1_name: string | null;
  player2_name: string | null;
  winner_id: string | null;
  game_state: string | null;
  state_version: number;
};

export type Ctx = {
  admin: SupabaseClient;
  room: Room;
  uid: string;
  email: string;
  body: Record<string, unknown>;
  // deno-lint-ignore no-explicit-any
  state: any;
};

export type Outcome = {
  // deno-lint-ignore no-explicit-any
  state: any;
  turnUid: string | null;
  finished?: boolean;
  winnerId?: string | null;
  response?: Record<string, unknown>;
  roomPatch?: Record<string, unknown>;
};

export class GameError extends Error {}

export function otherPlayer(room: Room, uid: string): string {
  return room.player1_id === uid ? (room.player2_id as string) : (room.player1_id as string);
}

export function toInt(value: unknown, min: number, max: number, message: string): number {
  if (typeof value !== "number" || !Number.isInteger(value) || value < min || value > max) {
    throw new GameError(message);
  }
  return value;
}

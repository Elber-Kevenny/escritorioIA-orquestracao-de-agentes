import type { RoomId } from "./types";

export const ROOM_ANCHORS: Record<RoomId, { x: number; y: number }> = {
  lounge: { x: 480, y: 453 },
  copa: { x: 480, y: 221 },
  workstation_suporte: { x: 744, y: 453 },
  workstation_mobile: { x: 744, y: 221 },
  recepcao: { x: 214, y: 221 },
  banheiro: { x: 214, y: 453 },
};

const ROOM_OFFSETS = [
  { x: 0, y: 0 },
  { x: -40, y: 0 },
  { x: 40, y: 0 },
  { x: 0, y: -16 },
  { x: 0, y: 16 },
  { x: -40, y: -16 },
  { x: 40, y: -16 },
  { x: -40, y: 16 },
  { x: 40, y: 16 },
];

export function roomPosition(room: RoomId, slot: number): { x: number; y: number } {
  const anchor = ROOM_ANCHORS[room];
  const offset = ROOM_OFFSETS[slot];
  return offset ? { x: anchor.x + offset.x, y: anchor.y + offset.y } : anchor;
}

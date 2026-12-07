import Phaser from "phaser";
import type { AgentState, AgentStatus, RoomId } from "../server/shared/types";
import { ROOM_ANCHORS } from "../server/shared/room-anchors";

export type AgentSelectHandler = (agentId: string) => void;

export interface AgentSpritesheetAsset {
  url: string;
  frameWidth: number;
  frameHeight: number;
  idleFrame: number;
  walkFrames: number[];
  workFrames?: number[];
}

export interface OfficeTilemapAsset {
  mapUrl: string;
  tilesetUrl: string;
  tilesetName: string;
  layerName?: string;
}

export interface OfficeSceneAssets {
  agentSpritesheet?: AgentSpritesheetAsset;
  tilemap?: OfficeTilemapAsset;
}

interface AgentVisual {
  container: Phaser.GameObjects.Container;
  hitZone: Phaser.GameObjects.Zone;
  sprite: Phaser.GameObjects.Sprite;
  shadow: Phaser.GameObjects.Ellipse;
  statusDot: Phaser.GameObjects.Arc;
  nameLabel: Phaser.GameObjects.Text;
  activityLabel: Phaser.GameObjects.Text;
  agent: AgentState;
  avatarIndex: number;
  targetX: number;
  targetY: number;
  moving: boolean;
  walkClock: number;
  walkFrame: number;
}

interface RoomLayout {
  id: RoomId;
  name: string;
  x: number;
  y: number;
  width: number;
  height: number;
  floor: number;
}

type AgentPose = "idle" | "walk" | "work";

const WORLD_WIDTH = 960;
const WORLD_HEIGHT = 560;
const BUILDING = { x: 80, y: 58, width: 800, height: 432 };
const AGENT_SHEET_KEY = "office-agent-sheet";
const TILEMAP_KEY = "office-tilemap";
const TILESET_KEY = "office-tileset";
const TOP_ROOMS: RoomLayout[] = [
  {
    id: "recepcao",
    name: "Recepção",
    x: 84,
    y: 62,
    width: 262,
    height: 194,
    floor: 0xcbbd9b,
  },
  {
    id: "copa",
    name: "Copa",
    x: 348,
    y: 62,
    width: 262,
    height: 194,
    floor: 0xc5b187,
  },
  {
    id: "workstation_mobile",
    name: "App Mobile",
    x: 612,
    y: 62,
    width: 264,
    height: 194,
    floor: 0xbfc6c9,
  },
];
const BOTTOM_ROOMS: RoomLayout[] = [
  {
    id: "banheiro",
    name: "Banheiros",
    x: 84,
    y: 304,
    width: 262,
    height: 182,
    floor: 0xa9c5c6,
  },
  {
    id: "lounge",
    name: "Lounge",
    x: 348,
    y: 304,
    width: 262,
    height: 182,
    floor: 0x4d925b,
  },
  {
    id: "workstation_suporte",
    name: "Suporte",
    x: 612,
    y: 304,
    width: 264,
    height: 182,
    floor: 0xb9b7a9,
  },
];
const ROOM_LAYOUT = [...TOP_ROOMS, ...BOTTOM_ROOMS];
const STATUS_COLORS: Record<AgentStatus, number> = {
  IDLE: 0x75d6a5,
  EXECUTANDO: 0x73c2ee,
  EM_PAUSA: 0xe6bd70,
  AGUARDANDO_INPUT: 0xc99fea,
  ERRO: 0xf17e83,
};
const STATUS_LABELS: Record<AgentStatus, string> = {
  IDLE: "Ocioso",
  EXECUTANDO: "Executando",
  EM_PAUSA: "Em pausa",
  AGUARDANDO_INPUT: "Aguardando input",
  ERRO: "Com erro",
};
export class OfficeScene extends Phaser.Scene {
  private readonly agentObjects = new Map<string, AgentVisual>();
  private readonly assets: OfficeSceneAssets;
  private onSelectAgent: AgentSelectHandler;
  private ready = false;
  private pendingAgents: AgentState[] = [];

  constructor(
    onSelectAgent: AgentSelectHandler,
    assets: OfficeSceneAssets = {},
  ) {
    super({ key: "OfficeScene" });
    this.onSelectAgent = onSelectAgent;
    this.assets = assets;
  }

  preload(): void {
    const spriteSheet = this.assets.agentSpritesheet;
    if (spriteSheet && !this.textures.exists(AGENT_SHEET_KEY)) {
      this.load.spritesheet(AGENT_SHEET_KEY, spriteSheet.url, {
        frameWidth: spriteSheet.frameWidth,
        frameHeight: spriteSheet.frameHeight,
      });
    }

    const tilemap = this.assets.tilemap;
    if (tilemap && !this.cache.tilemap.exists(TILEMAP_KEY)) {
      this.load.tilemapTiledJSON(TILEMAP_KEY, tilemap.mapUrl);
      if (!this.textures.exists(TILESET_KEY)) {
        this.load.image(TILESET_KEY, tilemap.tilesetUrl);
      }
    }
  }

  setSelectAgentHandler(handler: AgentSelectHandler): void {
    this.onSelectAgent = handler;
  }

  create(): void {
    this.cameras.main.setBackgroundColor("#397448");
    this.createAgentAnimations();
    if (!this.drawExternalTilemap()) {
      this.drawEnvironment();
      this.drawRoomsAndFurniture();
    }
    this.drawRoomLabels();
    this.ready = true;
    this.renderAgents(this.pendingAgents);
  }

  update(time: number, delta: number): void {
    this.updateMovement(time, delta);
  }

  setAgents(agents: AgentState[]): void {
    if (!this.ready) {
      this.pendingAgents = agents;
      return;
    }
    this.renderAgents(agents);
  }

  private drawExternalTilemap(): boolean {
    const asset = this.assets.tilemap;
    if (
      !asset ||
      !this.cache.tilemap.exists(TILEMAP_KEY) ||
      !this.textures.exists(TILESET_KEY)
    ) {
      return false;
    }

    const map = this.make.tilemap({ key: TILEMAP_KEY });
    const tileset = map.addTilesetImage(asset.tilesetName, TILESET_KEY);
    if (!tileset) return false;
    const layer = map.createLayer(asset.layerName ?? "ground", tileset, 0, 0);
    if (!layer) return false;
    layer.setDepth(0);
    return true;
  }

  private drawEnvironment(): void {
    const ground = this.add.graphics();
    ground.fillStyle(0x397448, 1);
    ground.fillRect(0, 0, WORLD_WIDTH, WORLD_HEIGHT);
    for (let y = 8; y < WORLD_HEIGHT; y += 24) {
      for (let x = 8; x < WORLD_WIDTH; x += 24) {
        if ((x / 24 + y / 24) % 3 === 0) {
          ground.fillStyle(0x43834b, 1);
          ground.fillRect(x, y, 4, 4);
        }
        if ((x / 24 + y / 24) % 5 === 0) {
          ground.fillStyle(0x6b9b4e, 1);
          ground.fillRect(x + 10, y + 8, 3, 3);
        }
      }
    }

    ground.fillStyle(0xc9c5a6, 1);
    ground.fillRect(28, 492, 904, 36);
    ground.fillStyle(0xdad4b9, 1);
    for (let x = 32; x < 930; x += 28) ground.fillRect(x, 494, 16, 3);
    ground.fillStyle(0x292f3a, 1);
    ground.fillRect(0, 530, WORLD_WIDTH, 30);
    ground.fillStyle(0xf0c86c, 1);
    for (let x = 26; x < WORLD_WIDTH; x += 64) ground.fillRect(x, 543, 28, 3);

    ground.fillStyle(0xb7af8e, 1);
    ground.fillRect(450, BUILDING.y + BUILDING.height, 60, 42);
    ground.fillStyle(0xd3caa6, 1);
    for (let y = 492; y < 530; y += 12) ground.fillRect(452, y, 56, 2);

    for (const [x, y] of [
      [34, 74],
      [34, 170],
      [34, 294],
      [34, 428],
      [924, 76],
      [924, 182],
      [924, 320],
      [924, 445],
      [158, 30],
      [382, 30],
      [658, 30],
      [816, 30],
      [128, 516],
      [244, 516],
      [708, 516],
      [826, 516],
    ]) {
      this.drawTree(ground, x, y);
    }

    ground.fillStyle(0x315e3a, 1);
    for (const x of [105, 150, 195, 765, 810, 855]) {
      ground.fillRect(x, 499, 28, 10);
      ground.fillStyle(0x77a34c, 1);
      ground.fillRect(x + 2, 496, 24, 6);
      ground.fillStyle(0x315e3a, 1);
    }
  }

  private drawRoomsAndFurniture(): void {
    this.drawBuilding();
    const furniture = this.add.graphics();
    this.drawReception(furniture);
    this.drawKitchen(furniture);
    this.drawWorkstations(furniture, 636, 94, 3, 2, 0x4a9dc0);
    this.drawBathroom(furniture);
    this.drawLounge(furniture);
    this.drawWorkstations(furniture, 636, 336, 3, 2, 0x5479bc);
  }

  private createOrUpdateAgentVisual(agent: AgentState): void {
    const targetX = agent.targetX ?? ROOM_ANCHORS[agent.currentRoom].x;
    const targetY = agent.targetY ?? ROOM_ANCHORS[agent.currentRoom].y;
    let visual = this.agentObjects.get(agent.id);

    if (!visual) {
      visual = this.createAgentVisual(agent, agent.x, agent.y);
      this.agentObjects.set(agent.id, visual);
      if (visual.container.x !== targetX || visual.container.y !== targetY) {
        this.moveAgent(visual, agent, targetX, targetY);
      } else {
        this.setAgentPose(visual);
      }
    } else {
      visual.agent = agent;
      if (visual.targetX !== targetX || visual.targetY !== targetY) {
        this.moveAgent(visual, agent, targetX, targetY);
      } else if (!visual.moving) {
        this.setAgentPose(visual);
      }
    }

    visual.agent = agent;
    visual.statusDot.setFillStyle(STATUS_COLORS[agent.status]);
    visual.nameLabel.setText(agent.name);
    visual.activityLabel.setText(this.getActivityLabel(agent));
  }

  private createAgentVisual(
    agent: AgentState,
    x: number,
    y: number,
  ): AgentVisual {
    const avatarIndex = agent.avatarIndex;
    this.ensureProceduralAgentTextures(avatarIndex);
    const useSpritesheet = this.hasAgentSpritesheet();
    const sprite = this.add.sprite(
      0,
      0,
      useSpritesheet
        ? AGENT_SHEET_KEY
        : this.proceduralTexture(avatarIndex, "idle"),
      useSpritesheet ? this.assets.agentSpritesheet?.idleFrame : undefined,
    );
    if (useSpritesheet) {
      sprite.setTint(this.avatarShirtColor(avatarIndex));
    }
    const shadow = this.add.ellipse(0, 17, 24, 7, 0x213329, 0.34);
    const badgeBackground = this.add
      .rectangle(0, -37, 116, 17, 0x1d2b37, 0.96)
      .setStrokeStyle(1, 0x688078);
    const statusDot = this.add.circle(-51, -37, 3, STATUS_COLORS[agent.status]);
    const activityLabel = this.add
      .text(-44, -37, this.getActivityLabel(agent), {
        fontFamily: "monospace",
        fontSize: "8px",
        color: "#f4f0dc",
        align: "left",
        fixedWidth: 96,
        fixedHeight: 16,
        padding: { left: 1, top: 3 },
      })
      .setOrigin(0, 0.5);
    const nameLabel = this.add
      .text(0, 29, agent.name, {
        fontFamily: "monospace",
        fontSize: "9px",
        color: "#fff8dc",
        align: "center",
        backgroundColor: "#263440",
        padding: { x: 4, y: 2 },
      })
      .setOrigin(0.5);
    const container = this.add.container(x, y, [
      shadow,
      sprite,
      badgeBackground,
      statusDot,
      activityLabel,
      nameLabel,
    ]);
    container.setSize(120, 88);
    const hitZone = this.add.zone(x, y, 44, 52);
    hitZone.setInteractive({ useHandCursor: true });
    hitZone.on("pointerdown", () => {
      const selectedAgent = container.getData("agent") as AgentState;
      this.onSelectAgent(selectedAgent.id);
    });
    container.setData("agent", agent);
    container.setDepth(10);
    hitZone.setData("agentId", agent.id);
    hitZone.setDepth(11);

    return {
      container,
      hitZone,
      sprite,
      shadow,
      statusDot,
      nameLabel,
      activityLabel,
      agent,
      avatarIndex,
      targetX: x,
      targetY: y,
      moving: false,
      walkClock: 0,
      walkFrame: 0,
    };
  }

  private renderAgents(agents: AgentState[]): void {
    for (const agent of agents) this.createOrUpdateAgentVisual(agent);
  }

  private moveAgent(
    visual: AgentVisual,
    agent: AgentState,
    targetX: number,
    targetY: number,
  ): void {
    this.tweens.killTweensOf(visual.container);
    this.tweens.killTweensOf(visual.hitZone);
    visual.agent = agent;
    visual.targetX = targetX;
    visual.targetY = targetY;
    visual.moving = true;
    visual.walkClock = 0;
    if (this.hasAgentSpritesheet()) {
      visual.sprite.play("office-agent-walk");
    }
    const distance = Phaser.Math.Distance.Between(
      visual.container.x,
      visual.container.y,
      targetX,
      targetY,
    );
    this.tweens.add({
      targets: [visual.container, visual.hitZone],
      x: targetX,
      y: targetY,
      duration: Phaser.Math.Clamp(distance * 3, 500, 1400),
      ease: "Sine.easeInOut",
      onComplete: () => {
        visual.moving = false;
        this.setAgentPose(visual);
      },
    });
  }

  private updateMovement(time: number, delta: number): void {
    for (const visual of this.agentObjects.values()) {
      if (visual.moving) {
        visual.walkClock += delta;
        visual.sprite.y = Math.round(Math.sin(time / 55) * 2);
        visual.shadow.scaleX = 0.9 + Math.sin(time / 70) * 0.08;
        if (!this.hasAgentSpritesheet()) {
          const frame = Math.floor(visual.walkClock / 120) % 2;
          if (frame !== visual.walkFrame) {
            visual.walkFrame = frame;
            visual.sprite.setTexture(
              this.proceduralTexture(visual.avatarIndex, "walk", frame),
            );
          }
        }
      } else {
        visual.sprite.y =
          visual.agent.status === "EXECUTANDO"
            ? Math.round(Math.sin(time / 360) * 0.75)
            : 0;
        visual.shadow.scaleX = 1;
      }
    }
  }

  private setAgentPose(visual: AgentVisual): void {
    const pose: AgentPose =
      visual.agent.status === "EXECUTANDO" ? "work" : "idle";
    if (this.hasAgentSpritesheet()) {
      const animationKey = `office-agent-${pose}`;
      if (visual.sprite.anims.currentAnim?.key !== animationKey) {
        visual.sprite.play(animationKey);
      }
      return;
    }
    const texture = this.proceduralTexture(visual.avatarIndex, pose);
    if (visual.sprite.texture.key !== texture)
      visual.sprite.setTexture(texture);
  }

  private createAgentAnimations(): void {
    const sheet = this.assets.agentSpritesheet;
    if (!sheet || !this.textures.exists(AGENT_SHEET_KEY)) return;

    const createAnimation = (
      key: string,
      frames: number[],
      frameRate: number,
    ): void => {
      if (frames.length === 0 || this.anims.exists(key)) return;
      this.anims.create({
        key,
        frames: this.anims.generateFrameNumbers(AGENT_SHEET_KEY, { frames }),
        frameRate,
        repeat: -1,
      });
    };

    createAnimation("office-agent-idle", [sheet.idleFrame], 1);
    createAnimation("office-agent-walk", sheet.walkFrames, 8);
    createAnimation(
      "office-agent-work",
      sheet.workFrames ?? [sheet.idleFrame],
      3,
    );
  }

  private hasAgentSpritesheet(): boolean {
    return Boolean(
      this.assets.agentSpritesheet && this.textures.exists(AGENT_SHEET_KEY),
    );
  }

  private ensureProceduralAgentTextures(avatarIndex: number): void {
    for (const pose of ["idle", "work"] as const) {
      const key = this.proceduralTexture(avatarIndex, pose);
      if (!this.textures.exists(key))
        this.drawProceduralAgentTexture(key, avatarIndex, pose, 0);
    }
    for (let frame = 0; frame < 2; frame += 1) {
      const key = this.proceduralTexture(avatarIndex, "walk", frame);
      if (!this.textures.exists(key))
        this.drawProceduralAgentTexture(key, avatarIndex, "walk", frame);
    }
  }

  private drawProceduralAgentTexture(
    key: string,
    avatarIndex: number,
    pose: AgentPose,
    walkFrame: number,
  ): void {
    const graphics = this.make.graphics({ x: 0, y: 0 });
    const outline = 0x293342;
    const shirt = this.avatarShirtColor(avatarIndex);
    const skin = [0xf0c7a1, 0xd79c73, 0x8e5e45, 0xe9b58e][
      avatarIndex % 4
    ];
    const hair = [0x343b55, 0x594334, 0x493c35, 0x20232b][
      avatarIndex % 4
    ];

    graphics.fillStyle(outline, 1);
    graphics.fillRect(8, 3, 16, 14);
    graphics.fillStyle(hair, 1);
    if (avatarIndex % 3 === 0) {
      graphics.fillRect(8, 2, 16, 5);
      graphics.fillRect(7, 5, 3, 7);
      graphics.fillRect(22, 5, 3, 5);
    } else if (avatarIndex % 3 === 1) {
      graphics.fillRect(7, 2, 18, 4);
      graphics.fillRect(6, 4, 20, 3);
      graphics.fillRect(8, 6, 3, 5);
    } else {
      graphics.fillRect(8, 1, 16, 5);
      graphics.fillRect(7, 5, 3, 10);
      graphics.fillRect(22, 5, 3, 10);
    }
    graphics.fillStyle(skin, 1);
    graphics.fillRect(10, 7, 12, 9);
    graphics.fillRect(12, 15, 8, 4);
    graphics.fillStyle(0x4b3b38, 1);
    graphics.fillRect(12, 10, 2, 2);
    graphics.fillRect(19, 10, 2, 2);
    graphics.fillStyle(0xb56d68, 1);
    graphics.fillRect(15, 14, 3, 1);

    graphics.fillStyle(outline, 1);
    graphics.fillRect(6, 18, 20, 15);
    graphics.fillStyle(shirt, 1);
    graphics.fillRect(8, 18, 16, 12);
    graphics.fillStyle(0xffffff, 0.68);
    graphics.fillRect(11, 19, 3, 8);
    graphics.fillStyle(0xf2d88b, 1);
    if (avatarIndex % 2 === 0) {
      graphics.fillRect(18, 20, 3, 3);
    } else {
      graphics.fillRect(9, 20, 3, 3);
      graphics.fillRect(19, 20, 3, 6);
    }

    const armOffset = pose === "work" ? 2 : 0;
    graphics.fillStyle(outline, 1);
    graphics.fillRect(4, 19, 5, 12);
    graphics.fillRect(23, 19 - armOffset, 5, 11);
    graphics.fillStyle(shirt, 1);
    graphics.fillRect(5, 20, 3, 9);
    graphics.fillRect(24, 20 - armOffset, 3, 8);
    graphics.fillStyle(skin, 1);
    graphics.fillRect(5, 29, 4, 3);
    graphics.fillRect(24, 28 - armOffset, 4, 3);

    graphics.fillStyle(outline, 1);
    graphics.fillRect(9, 29, 14, 8);
    graphics.fillStyle(0x46566a, 1);
    graphics.fillRect(10, 30, 12, 5);
    if (pose === "walk") {
      const leftLegX = walkFrame === 0 ? 9 : 13;
      const rightLegX = walkFrame === 0 ? 16 : 12;
      graphics.fillStyle(outline, 1);
      graphics.fillRect(leftLegX, 34, 6, 5);
      graphics.fillRect(rightLegX, 34, 6, 5);
      graphics.fillStyle(0x303641, 1);
      graphics.fillRect(leftLegX - 1, 38, 7, 2);
      graphics.fillRect(rightLegX, 38, 7, 2);
    } else {
      graphics.fillStyle(outline, 1);
      graphics.fillRect(10, 34, 5, 5);
      graphics.fillRect(17, 34, 5, 5);
      graphics.fillStyle(0x303641, 1);
      graphics.fillRect(9, 38, 7, 2);
      graphics.fillRect(16, 38, 7, 2);
    }
    graphics.generateTexture(key, 32, 40);
    graphics.destroy();
  }

  private proceduralTexture(
    avatarIndex: number,
    pose: AgentPose,
    frame = 0,
  ): string {
    return `office-agent-${avatarIndex}-${pose}${pose === "walk" ? `-${frame}` : ""}`;
  }

  private avatarShirtColor(avatarIndex: number): number {
    const hue = (0.58 + avatarIndex * 0.618033988749895) % 1;
    return Phaser.Display.Color.HSLToColor(hue, 0.68, 0.54).color;
  }

  private getActivityLabel(agent: AgentState): string {
    if (agent.currentTool) return this.truncate(agent.currentTool, 17);
    return STATUS_LABELS[agent.status];
  }

  private truncate(value: string, maxLength: number): string {
    return value.length > maxLength
      ? `${value.slice(0, maxLength - 1)}…`
      : value;
  }

  private drawTree(
    graphics: Phaser.GameObjects.Graphics,
    x: number,
    y: number,
  ): void {
    graphics.fillStyle(0x65452e, 1);
    graphics.fillRect(x - 4, y + 8, 9, 16);
    graphics.fillStyle(0x245d38, 1);
    graphics.fillRect(x - 13, y, 27, 16);
    graphics.fillRect(x - 9, y - 5, 18, 8);
    graphics.fillStyle(0x4f984c, 1);
    graphics.fillRect(x - 9, y + 1, 18, 8);
    graphics.fillRect(x - 16, y + 5, 8, 8);
    graphics.fillStyle(0xb3c85b, 1);
    graphics.fillRect(x - 7, y + 1, 5, 4);
  }

  private drawBuilding(): void {
    const shadow = this.add.graphics();
    shadow.fillStyle(0x1d3c32, 1);
    shadow.fillRect(
      BUILDING.x + 8,
      BUILDING.y + 9,
      BUILDING.width,
      BUILDING.height,
    );

    const floors = this.add.graphics();
    for (const room of ROOM_LAYOUT) this.drawTiledFloor(floors, room);
    floors.fillStyle(0xb8b8a8, 1);
    floors.fillRect(84, 260, 792, 42);
    floors.fillStyle(0x9e9e91, 1);
    floors.fillRect(84, 260, 792, 4);
    floors.fillRect(84, 298, 792, 4);
    for (let x = 92; x < 870; x += 28) {
      floors.fillStyle(0xcac9b8, 1);
      floors.fillRect(x, 269, 18, 2);
      floors.fillRect(x, 291, 18, 2);
    }

    const walls = this.add.graphics();
    walls.fillStyle(0xf0d9a8, 1);
    walls.fillRect(BUILDING.x, BUILDING.y, BUILDING.width, 7);
    walls.fillRect(BUILDING.x, BUILDING.y, 7, BUILDING.height);
    walls.fillRect(
      BUILDING.x + BUILDING.width - 7,
      BUILDING.y,
      7,
      BUILDING.height,
    );
    walls.fillRect(
      BUILDING.x,
      BUILDING.y + BUILDING.height - 7,
      BUILDING.width,
      7,
    );

    walls.fillStyle(0x50443e, 1);
    walls.fillRect(346, 62, 2, 194);
    walls.fillRect(610, 62, 2, 194);
    walls.fillRect(346, 304, 2, 182);
    walls.fillRect(610, 304, 2, 182);
    walls.fillRect(84, 256, 792, 5);
    walls.fillRect(84, 301, 792, 5);
    for (const opening of [214, 479, 744]) {
      walls.fillStyle(0xb8b8a8, 1);
      walls.fillRect(opening - 21, 255, 42, 8);
      walls.fillRect(opening - 21, 299, 42, 8);
      walls.fillStyle(0x786952, 1);
      walls.fillRect(opening - 21, 256, 42, 2);
      walls.fillRect(opening - 21, 301, 42, 2);
    }
  }

  private drawTiledFloor(
    graphics: Phaser.GameObjects.Graphics,
    room: RoomLayout,
  ): void {
    graphics.fillStyle(room.floor, 1);
    graphics.fillRect(room.x, room.y, room.width, room.height);
    const tileColors = [0xffffff, 0x2a2926];
    for (let y = room.y + 8; y < room.y + room.height - 4; y += 24) {
      for (let x = room.x + 8; x < room.x + room.width - 4; x += 24) {
        const index =
          Math.floor((x - room.x) / 24) + Math.floor((y - room.y) / 24);
        graphics.fillStyle(
          tileColors[index % 2],
          index % 2 === 0 ? 0.07 : 0.035,
        );
        graphics.fillRect(x, y, 2, 2);
      }
    }
  }

  private drawReception(g: Phaser.GameObjects.Graphics): void {
    this.drawCounter(g, 118, 132, 86, 28, 0x9c6545);
    this.drawChair(g, 122, 181, 0x507b9a);
    this.drawChair(g, 160, 181, 0x507b9a);
    this.drawChair(g, 198, 181, 0x507b9a);
    this.drawPlant(g, 303, 98);
    this.drawPlant(g, 107, 230);
    g.fillStyle(0xb6d5dc, 1);
    g.fillRect(238, 112, 52, 29);
    g.fillStyle(0x567f9f, 1);
    g.fillRect(242, 116, 44, 21);
    g.fillStyle(0xf2d88b, 1);
    g.fillRect(247, 121, 18, 3);
  }

  private drawKitchen(g: Phaser.GameObjects.Graphics): void {
    this.drawCounter(g, 379, 91, 188, 24, 0x855b40);
    g.fillStyle(0xd8d2bb, 1);
    g.fillRect(387, 95, 48, 15);
    g.fillStyle(0x7aa5a0, 1);
    g.fillRect(441, 95, 34, 15);
    g.fillStyle(0x413b39, 1);
    g.fillRect(481, 95, 30, 15);
    for (let x = 486; x < 508; x += 10) g.fillRect(x, 99, 5, 5);
    this.drawCounter(g, 418, 150, 120, 34, 0xb77f4f);
    for (const x of [402, 448, 494, 540]) this.drawChair(g, x, 143, 0x4a7597);
    for (const x of [402, 448, 494, 540]) this.drawChair(g, x, 186, 0x4a7597);
    this.drawPlant(g, 575, 218);
  }

  private drawWorkstations(
    g: Phaser.GameObjects.Graphics,
    startX: number,
    startY: number,
    columns: number,
    rows: number,
    accent: number,
  ): void {
    for (let row = 0; row < rows; row += 1) {
      for (let column = 0; column < columns; column += 1) {
        this.drawDesk(g, startX + column * 76, startY + row * 67, accent);
      }
    }
    this.drawPlant(g, startX + columns * 76 + 8, startY + 102);
  }

  private drawBathroom(g: Phaser.GameObjects.Graphics): void {
    for (let x = 102; x <= 270; x += 56) {
      g.fillStyle(0xdde8dc, 1);
      g.fillRect(x, 332, 48, 66);
      g.fillStyle(0x668d93, 1);
      g.fillRect(x, 332, 48, 4);
      g.fillRect(x + 45, 332, 3, 66);
      g.fillStyle(0xf4f0dc, 1);
      g.fillRect(x + 14, 354, 21, 22);
      g.fillStyle(0x83aeb0, 1);
      g.fillRect(x + 18, 359, 13, 12);
      g.fillStyle(0xdde8dc, 1);
      g.fillRect(x + 8, 386, 32, 4);
    }
    for (const x of [112, 156, 200, 244, 288]) {
      g.fillStyle(0xe4e1d3, 1);
      g.fillRect(x, 423, 27, 18);
      g.fillStyle(0x7ba7a7, 1);
      g.fillRect(x + 4, 427, 19, 10);
      g.fillStyle(0xf2f0e4, 1);
      g.fillRect(x + 9, 429, 9, 6);
    }
  }

  private drawLounge(g: Phaser.GameObjects.Graphics): void {
    this.drawCouch(g, 376, 354, 0x478ec0);
    this.drawCouch(g, 376, 416, 0x478ec0);
    this.drawCouch(g, 514, 386, 0x377cae);
    this.drawCounter(g, 440, 383, 54, 27, 0xb77d47);
    this.drawCounter(g, 430, 325, 79, 20, 0x614d8e);
    for (const x of [437, 458, 479, 500]) {
      g.fillStyle(0xd86f85, 1);
      g.fillRect(x, 329, 15, 11);
    }
    this.drawPlant(g, 584, 452);
    this.drawPlant(g, 368, 461);
  }

  private drawCounter(
    g: Phaser.GameObjects.Graphics,
    x: number,
    y: number,
    width: number,
    height: number,
    color: number,
  ): void {
    g.fillStyle(0x554237, 1);
    g.fillRect(x + 3, y + 4, width, height);
    g.fillStyle(color, 1);
    g.fillRect(x, y, width, height);
    g.fillStyle(0xe3bd7b, 1);
    g.fillRect(x + 3, y + 3, width - 6, 3);
    g.fillStyle(0x5d493b, 1);
    g.fillRect(x + 6, y + height, 5, 5);
    g.fillRect(x + width - 11, y + height, 5, 5);
  }

  private drawDesk(
    g: Phaser.GameObjects.Graphics,
    x: number,
    y: number,
    accent: number,
  ): void {
    this.drawChair(g, x + 24, y + 27, 0x536e87);
    g.fillStyle(0x55483b, 1);
    g.fillRect(x + 2, y + 4, 53, 24);
    g.fillStyle(0xb17e51, 1);
    g.fillRect(x, y, 53, 22);
    g.fillStyle(0x3e424b, 1);
    g.fillRect(x + 17, y + 3, 20, 14);
    g.fillStyle(accent, 1);
    g.fillRect(x + 20, y + 6, 14, 8);
    g.fillStyle(0xddd4bd, 1);
    g.fillRect(x + 22, y + 18, 10, 2);
    g.fillStyle(0x654d3c, 1);
    g.fillRect(x + 5, y + 22, 4, 7);
    g.fillRect(x + 44, y + 22, 4, 7);
  }

  private drawChair(
    g: Phaser.GameObjects.Graphics,
    x: number,
    y: number,
    color: number,
  ): void {
    g.fillStyle(0x343b42, 1);
    g.fillRect(x + 2, y + 9, 17, 7);
    g.fillStyle(color, 1);
    g.fillRect(x, y, 20, 10);
    g.fillStyle(0x75909a, 1);
    g.fillRect(x + 3, y + 2, 14, 3);
    g.fillStyle(0x343b42, 1);
    g.fillRect(x + 3, y + 15, 3, 5);
    g.fillRect(x + 15, y + 15, 3, 5);
  }

  private drawCouch(
    g: Phaser.GameObjects.Graphics,
    x: number,
    y: number,
    color: number,
  ): void {
    g.fillStyle(0x315a60, 1);
    g.fillRect(x + 2, y + 5, 61, 25);
    g.fillStyle(color, 1);
    g.fillRect(x, y, 62, 23);
    g.fillStyle(0x75b1d0, 1);
    g.fillRect(x + 5, y + 4, 24, 14);
    g.fillRect(x + 33, y + 4, 24, 14);
    g.fillStyle(0x305b83, 1);
    g.fillRect(x + 5, y + 20, 5, 5);
    g.fillRect(x + 52, y + 20, 5, 5);
  }

  private drawPlant(
    g: Phaser.GameObjects.Graphics,
    x: number,
    y: number,
  ): void {
    g.fillStyle(0x815b3d, 1);
    g.fillRect(x - 7, y + 10, 15, 10);
    g.fillStyle(0xb87d4c, 1);
    g.fillRect(x - 9, y + 8, 19, 4);
    g.fillStyle(0x286347, 1);
    g.fillRect(x - 2, y - 5, 5, 16);
    g.fillRect(x - 11, y - 8, 10, 8);
    g.fillRect(x + 2, y - 11, 10, 9);
    g.fillRect(x - 7, y - 15, 9, 9);
    g.fillStyle(0x8db85a, 1);
    g.fillRect(x - 8, y - 6, 5, 4);
    g.fillRect(x + 4, y - 9, 4, 4);
  }

  private drawRoomLabels(): void {
    for (const room of ROOM_LAYOUT) {
      this.add
        .text(room.x + 8, room.y + 7, room.name, {
          fontFamily: "monospace",
          fontSize: "11px",
          color: "#f7e9be",
          backgroundColor: "#142443",
          padding: { x: 6, y: 4 },
        })
        .setDepth(5);
    }
  }
}

import { useEffect, useRef } from "react";
import Phaser from "phaser";
import type { AgentState } from "../server/shared/types";
import {
  OfficeScene,
  type AgentSelectHandler,
  type OfficeSceneAssets,
} from "./OfficeScene";

export interface OfficeCanvasProps {
  agents: AgentState[];
  onSelectAgent: AgentSelectHandler;
  assets?: OfficeSceneAssets;
}

export function OfficeCanvas({
  agents,
  onSelectAgent,
  assets,
}: OfficeCanvasProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const sceneRef = useRef<OfficeScene | null>(null);
  const agentsRef = useRef(agents);
  const onSelectRef = useRef(onSelectAgent);
  const assetsRef = useRef(assets);

  useEffect(() => {
    agentsRef.current = agents;
    sceneRef.current?.setAgents(agents);
  }, [agents]);

  useEffect(() => {
    onSelectRef.current = onSelectAgent;
    sceneRef.current?.setSelectAgentHandler((agentId) =>
      onSelectRef.current(agentId),
    );
  }, [onSelectAgent]);

  useEffect(() => {
    if (!containerRef.current) return;
    const scene = new OfficeScene(
      (agentId) => onSelectRef.current(agentId),
      assetsRef.current,
    );
    sceneRef.current = scene;
    const game = new Phaser.Game({
      type: Phaser.CANVAS,
      parent: containerRef.current,
      width: 960,
      height: 560,
      pixelArt: true,
      antialias: false,
      roundPixels: true,
      backgroundColor: "#397448",
      scene,
      scale: { mode: Phaser.Scale.FIT, autoCenter: Phaser.Scale.CENTER_BOTH },
    });

    return () => {
      sceneRef.current = null;
      game.destroy(true);
    };
  }, []);

  return (
    <div
      className="office-canvas"
      ref={containerRef}
      aria-label="Escritório dos agentes"
    />
  );
}

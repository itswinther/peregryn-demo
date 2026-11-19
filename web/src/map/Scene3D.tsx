import type { Incident, OperatorState } from "../contract";

export default function Scene3D(_: { state: OperatorState | null; selected: Incident | null; frozen: boolean; now: number }) {
  return <div className="map-canvas" />;
}

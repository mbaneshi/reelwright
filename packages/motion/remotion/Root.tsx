// Remotion adapter (#321): one composition whose only input is the AnimationSpec, validated by the
// runner (Zod) before it gets here. Canvas and duration come from the spec via calculateMetadata.
import { Composition } from "remotion";
import type { AnimationSpec } from "../../resolve/fusion/spec";
import { CatalogCompositions } from "./CatalogRoot";
import { Spec } from "./Spec";

type Props = { spec: AnimationSpec };

export const Root: React.FC = () => (
  <>
  <Composition
    id="Spec"
    component={Spec as React.FC<Props>}
    defaultProps={{ spec: { version: 0, canvas: { width: 1080, height: 1920, fps: 30, frames: 1 }, layers: [{ id: "bg", kind: "background", color: "ink" }] } } as Props}
    calculateMetadata={({ props }) => ({ width: props.spec.canvas.width, height: props.spec.canvas.height, fps: props.spec.canvas.fps, durationInFrames: props.spec.canvas.frames })}
  />
  <CatalogCompositions />
  </>
);

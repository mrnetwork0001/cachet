import React from "react";
import { Composition, Still } from "remotion";
import { Banner } from "./Banner";
import { Film } from "./Film";
import { T } from "./timing";

export const Root: React.FC = () => (
  <>
  <Composition id="Cachet" component={Film} durationInFrames={T.totalFrames} fps={T.fps} width={1920} height={1080} />
  <Still id="Banner" component={Banner} width={1600} height={640} />
  </>
);

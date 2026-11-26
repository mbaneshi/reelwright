import OBSWebSocket from "obs-websocket-js";

const OBS_URL = "ws://127.0.0.1:4455";

export async function withObs<T>(
  fn: (obs: OBSWebSocket) => Promise<T>,
): Promise<T> {
  const password = process.env.OBS_WS_PASSWORD;
  if (!password) throw new Error("OBS_WS_PASSWORD is not set");

  const obs = new OBSWebSocket();
  try {
    await obs.connect(OBS_URL, password);
  } catch {
    throw new Error(
      "OBS isn't running or not reachable — try the Run OBS button first.",
    );
  }

  try {
    return await fn(obs);
  } finally {
    await obs.disconnect();
  }
}

export function findSceneItemId(
  items: { sourceName: string; sceneItemId: number }[],
  sourceName: string,
): number {
  const item = items.find((i) => i.sourceName === sourceName);
  if (!item) throw new Error(`"${sourceName}" is not a source in this scene`);
  return item.sceneItemId;
}

export async function listScenes(): Promise<{ currentScene: string; scenes: string[] }> {
  return withObs(async (obs) => {
    const { scenes, currentProgramSceneName } = await obs.call("GetSceneList");
    return {
      currentScene: currentProgramSceneName,
      scenes: (scenes as Array<{ sceneName: string }>).map((s) => s.sceneName),
    };
  });
}

export async function switchScene(sceneName: string): Promise<void> {
  await withObs((obs) => obs.call("SetCurrentProgramScene", { sceneName }));
}

export async function listSources(): Promise<{
  sceneName: string;
  sources: { name: string; visible: boolean }[];
}> {
  return withObs(async (obs) => {
    const { sceneName } = await obs.call("GetCurrentProgramScene");
    const { sceneItems } = await obs.call("GetSceneItemList", { sceneName });
    return {
      sceneName,
      sources: (
        sceneItems as Array<{ sourceName: string; sceneItemEnabled: boolean }>
      ).map((item) => ({ name: item.sourceName, visible: item.sceneItemEnabled })),
    };
  });
}

export async function setSourceVisibility(
  sceneName: string,
  sourceName: string,
  visible: boolean,
): Promise<void> {
  await withObs(async (obs) => {
    const { sceneItems } = await obs.call("GetSceneItemList", { sceneName });
    const sceneItemId = findSceneItemId(
      sceneItems as Array<{ sourceName: string; sceneItemId: number }>,
      sourceName,
    );
    await obs.call("SetSceneItemEnabled", {
      sceneName,
      sceneItemId,
      sceneItemEnabled: visible,
    });
  });
}

export async function startRecording(): Promise<void> {
  await withObs((obs) => obs.call("StartRecord"));
}

export async function stopRecording(): Promise<{ outputPath?: string }> {
  return withObs((obs) => obs.call("StopRecord"));
}

// Points OBS at a session's 1-raw/: the current profile's record directory and every Source Record
// (camera ISO) filter's path. Both had to move together — on 2026-10-07 main takes went to the
// #255 folder while the camera ISO still landed in 2026-10-03-intro/1-raw.
import { withObs } from "@reelwright/obs";

export const EXPECTED_PROFILE = "screen-16x9";
export const SOURCE_RECORD_KIND = "source_record_filter";

export type Repoint = {
  profile: string;
  record: { from: string; to: string };
  isoFilters: { source: string; filter: string; from: string; to: string }[];
};

export async function pointObsAt(rawDir: string): Promise<Repoint> {
  return withObs(async (obs) => {
    const { outputActive } = await obs.call("GetRecordStatus");
    if (outputActive) throw new Error("OBS is recording right now — stop the take first");
    const { currentProfileName } = await obs.call("GetProfileList");
    const { recordDirectory } = await obs.call("GetRecordDirectory");
    await obs.call("SetRecordDirectory", { recordDirectory: rawDir });

    // Filters can sit on inputs or on scenes; look at both.
    const { inputs } = await obs.call("GetInputList");
    const { scenes } = await obs.call("GetSceneList");
    const sources = [
      ...(inputs as Array<{ inputName: string }>).map((i) => i.inputName),
      ...(scenes as Array<{ sceneName: string }>).map((s) => s.sceneName),
    ];

    const isoFilters: Repoint["isoFilters"] = [];
    for (const sourceName of sources) {
      const { filters } = await obs.call("GetSourceFilterList", { sourceName });
      for (const f of filters as Array<{ filterName: string; filterKind: string; filterSettings: { path?: string } }>) {
        if (f.filterKind !== SOURCE_RECORD_KIND) continue;
        await obs.call("SetSourceFilterSettings", {
          sourceName,
          filterName: f.filterName,
          filterSettings: { path: rawDir },
          overlay: true,
        });
        isoFilters.push({ source: sourceName, filter: f.filterName, from: f.filterSettings.path ?? "", to: rawDir });
      }
    }

    return { profile: currentProfileName, record: { from: recordDirectory, to: rawDir }, isoFilters };
  });
}

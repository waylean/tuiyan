import nvidiaJson from '../../../public/scenarios/nvidia_11_days.worldline.json';
import openaiJson from '../../../public/scenarios/openai_5_days.worldline.json';
import svbJson from '../../../public/scenarios/svb_48h_run.worldline.json';
import threeBodyJson from '../../../public/scenarios/three_body_deterrence.worldline.json';
import zombieJson from '../../../public/scenarios/zombie_day_zero.worldline.json';
import type { WorldScenario } from '../types';

export const NVIDIA_11_DAYS_SCENARIO = nvidiaJson as unknown as WorldScenario;
export const OPENAI_5_DAYS_SCENARIO = openaiJson as unknown as WorldScenario;
export const SVB_48H_RUN_SCENARIO = svbJson as unknown as WorldScenario;
export const THREE_BODY_DETERRENCE_SCENARIO = threeBodyJson as unknown as WorldScenario;
export const ZOMBIE_DAY_ZERO_SCENARIO = zombieJson as unknown as WorldScenario;

export const ALL_EXTERNAL_SCENARIOS: WorldScenario[] = [
  NVIDIA_11_DAYS_SCENARIO,
  OPENAI_5_DAYS_SCENARIO,
  SVB_48H_RUN_SCENARIO,
  ZOMBIE_DAY_ZERO_SCENARIO,
  THREE_BODY_DETERRENCE_SCENARIO,
];

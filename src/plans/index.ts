import { business } from './business';
import { content } from './content';
import { fitness } from './fitness';
import { food } from './food';
import { goal } from './goal';
import { moneyPlan } from './money';
import { sleep } from './sleep';
import type { Domain, PlanDef } from './types';

export const PLANS: PlanDef[] = [goal, fitness, food, sleep, moneyPlan, business, content];
export const planOf = (domain: Domain): PlanDef => PLANS.find((p) => p.domain === domain)!;

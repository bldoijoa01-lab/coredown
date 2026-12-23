import { CLASSIC_FEATURES, FEATURES } from '../src/core/config/features';

// 개편에서 끈 규칙(전력·산소·포만감·포탑 탄약)의 코드를 지킨다. 다른 import보다 먼저 불러야 한다.
Object.assign(FEATURES, CLASSIC_FEATURES);

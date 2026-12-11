import releaseCore,{validateExploreAuth307,ExploreLikeBatchScheduler103 as ExistingLikeScheduler} from './production-main.mjs';
import {composeSharedScheduler,legacySchedulerClass} from './release-shared-like-scheduler.mjs';
const canonical=composeSharedScheduler(releaseCore);
export const ExploreLikeBatchScheduler103=legacySchedulerClass(ExistingLikeScheduler);
export * from './production-main.mjs';
import {composeProductionFollow797} from './production-follow-797.mjs';
import {runOwnerFollowPrecommit557} from './app607/owner-follow-precommit-557.mjs';
import {reserveOwnerFollowViaService601} from './app605/owner-follow-service-601.mjs';
export default composeProductionFollow797(canonical,{authenticate:validateExploreAuth307,precommit:runOwnerFollowPrecommit557,reserve:reserveOwnerFollowViaService601});
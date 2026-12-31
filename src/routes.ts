import type { Router } from "framework7/types";
import HomePage from "./features/feed/HomePage";
import ThreadPage from "./features/feed/ThreadPage";
import GroupsPage from "./features/groups/GroupsPage";
import ClipsPage from "./features/clips/ClipsPage";
import FeedsPage from "./features/feeds/FeedsPage";
import LinkPage from "./features/link/LinkPage";
import FeedPage from "./features/feeds/FeedPage";
import MakeFeedPage from "./features/feeds/MakeFeedPage";
import OwnFeedPage from "./features/feeds/OwnFeedPage";
import ListPage from "./features/lists/ListPage";
import ListsPage from "./features/lists/ListsPage";
import ActivityPage from "./features/activity/ActivityPage";
import RequestsPage from "./features/activity/RequestsPage";
import MessagesPage from "./features/messages/MessagesPage";
import ComposePage from "./features/composer/ComposePage";
import NewStoryPage from "./features/stories/NewStoryPage";
import PastStoriesPage from "./features/stories/PastStoriesPage";
import ProfilePage from "./features/profile/ProfilePage";
import PersonPage from "./features/profile/PersonPage";
import { ConnectionsPage, LabelersPage, SettingsPage } from "./features/more/MorePages";
import { PacksPage } from "./features/packs/PacksPage";
import KeywordFiltersPage from "./features/more/KeywordFiltersPage";
import EntityPage from "./features/entity/EntityPage";
import TrendPage from "./features/search/TrendPage";
import TagPage from "./features/tags/TagPage";
import SearchPage from "./features/search/SearchPage";

// Framework7 paths end with a slash. Each tab is a <View> in App.tsx that
// starts at its own root path and keeps its own back-stack.
const routes: Router.RouteParameters[] = [
  { path: "/", component: HomePage },
  { path: "/groups/", component: GroupsPage },
  { path: "/clips/", component: ClipsPage },
  { path: "/feeds/", component: FeedsPage },
  { path: "/feed/", component: FeedPage },
  { path: "/feeds/new/", component: MakeFeedPage },
  { path: "/feeds/edit/", component: MakeFeedPage },
  { path: "/feeds/mine/", component: OwnFeedPage },
  { path: "/link/", component: LinkPage },
  { path: "/search/", component: SearchPage },
  { path: "/tag/", component: TagPage },
  { path: "/trend/", component: TrendPage },
  { path: "/about/", component: EntityPage },
  { path: "/messages/", component: MessagesPage },
  { path: "/profile/", component: ProfilePage },
  { path: "/activity/profile/", component: ProfilePage },
  { path: "/person/", component: PersonPage },
  { path: "/activity/post/:id/", component: ThreadPage },
  { path: "/post/:id/", component: ThreadPage },
  { path: "/thread/", component: ThreadPage },
  { path: "/activity/", component: ActivityPage },
  { path: "/requests/", component: RequestsPage },
  { path: "/compose/", component: ComposePage },
  { path: "/story/new/", component: NewStoryPage },
  { path: "/stories/past/", component: PastStoriesPage },
  { path: "/saved/", component: ProfilePage },
  { path: "/lists/", component: ListsPage },
  { path: "/lists/view/", component: ListPage },
  { path: "/starter-packs/", component: PacksPage },
  { path: "/labelers/", component: LabelersPage },
  { path: "/settings/", component: SettingsPage },
  { path: "/settings/keyword-filters/", component: KeywordFiltersPage },
  { path: "/settings/connections/", component: ConnectionsPage },
];

export default routes;

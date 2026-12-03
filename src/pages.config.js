/**
 * pages.config.js - Page routing configuration
 * 
 * This file is AUTO-GENERATED. Do not add imports or modify PAGES manually.
 * Pages are auto-registered when you create files in the ./pages/ folder.
 * 
 * THE ONLY EDITABLE VALUE: mainPage
 * This controls which page is the landing page (shown when users visit the app).
 * 
 * Example file structure:
 * 
 *   import HomePage from './pages/HomePage';
 *   import Dashboard from './pages/Dashboard';
 *   import Settings from './pages/Settings';
 *   
 *   export const PAGES = {
 *       "HomePage": HomePage,
 *       "Dashboard": Dashboard,
 *       "Settings": Settings,
 *   }
 *   
 *   export const pagesConfig = {
 *       mainPage: "HomePage",
 *       Pages: PAGES,
 *   };
 * 
 * Example with Layout (wraps all pages):
 *
 *   import Home from './pages/Home';
 *   import Settings from './pages/Settings';
 *   import __Layout from './Layout.jsx';
 *
 *   export const PAGES = {
 *       "Home": Home,
 *       "Settings": Settings,
 *   }
 *
 *   export const pagesConfig = {
 *       mainPage: "Home",
 *       Pages: PAGES,
 *       Layout: __Layout,
 *   };
 *
 * To change the main page from HomePage to Dashboard, use find_replace:
 *   Old: mainPage: "HomePage",
 *   New: mainPage: "Dashboard",
 *
 * The mainPage value must match a key in the PAGES object exactly.
 */
import AdViewer from './pages/AdViewer';
import AdminPanel from './pages/AdminPanel';
import AdvertiserPanel from './pages/AdvertiserPanel';
import AdvertiserRegister from './pages/AdvertiserRegister';
import AdvertiserSubscriptions from './pages/AdvertiserSubscriptions';
import BattlePass from './pages/BattlePass';
import Cashback from './pages/Cashback';
import CashbackStore from './pages/CashbackStore';
import Contact from './pages/Contact';
import Dashboard from './pages/Dashboard';
import EarnAds from './pages/EarnAds';
import Games from './pages/Games';
import Missions from './pages/Missions';
import Payments from './pages/Payments';
import PointsHistory from './pages/PointsHistory';
import Profile from './pages/Profile';
import Ranking from './pages/Ranking';
import Referrals from './pages/Referrals';
import Shop from './pages/Shop';
import Tournaments from './pages/Tournaments';
import Contests from './pages/Contests';
import AdminBanners from './pages/AdminBanners';
import AdminAchievements from './pages/AdminAchievements';
import LandingPage from './pages/LandingPage';
import RewardsCatalog from './pages/RewardsCatalog';
import PaidShop from './pages/PaidShop';
import FinancialCenter from './pages/FinancialCenter';
import Offerwall from './pages/Offerwall';
import ResetPassword from './pages/ResetPassword';
import __Layout from './Layout.jsx';


export const PAGES = {
    "AdViewer": AdViewer,
    "AdminPanel": AdminPanel,
    "AdvertiserPanel": AdvertiserPanel,
    "AdvertiserRegister": AdvertiserRegister,
    "AdvertiserSubscriptions": AdvertiserSubscriptions,
    "BattlePass": BattlePass,
    "Cashback": Cashback,
    "CashbackStore": CashbackStore,
    "Contact": Contact,
    "Dashboard": Dashboard,
    "EarnAds": EarnAds,
    "Games": Games,
    "Missions": Missions,
    "Payments": Payments,
    "PointsHistory": PointsHistory,
    "Profile": Profile,
    "Ranking": Ranking,
    "Referrals": Referrals,
    "Shop": Shop,
    "Tournaments": Tournaments,
    "Contests": Contests,
    "AdminBanners": AdminBanners,
    "AdminAchievements": AdminAchievements,
    "LandingPage": LandingPage,
    "RewardsCatalog": RewardsCatalog,
    "PaidShop": PaidShop,
    "FinancialCenter": FinancialCenter,
    "Offerwall": Offerwall,
    "ResetPassword": ResetPassword,
}

export const pagesConfig = {
    mainPage: "LandingPage",
    Pages: PAGES,
    Layout: __Layout,
};
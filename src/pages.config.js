/**
 * pages.config.js - Page routing configuration
 *
 * THE ONLY EDITABLE VALUE: mainPage
 */
import { lazy } from 'react';
import __Layout from './Layout.jsx';

/** Strona startowa ładowana od razu (LCP). */
import LandingPage from './pages/LandingPage';

const AdViewer = lazy(() => import('./pages/AdViewer'));
const AdminPanel = lazy(() => import('./pages/AdminPanel'));
const AdvertiserPanel = lazy(() => import('./pages/AdvertiserPanel'));
const AdvertiserRegister = lazy(() => import('./pages/AdvertiserRegister'));
const AdvertiserSubscriptions = lazy(() => import('./pages/AdvertiserSubscriptions'));
const BattlePass = lazy(() => import('./pages/BattlePass'));
const Cashback = lazy(() => import('./pages/Cashback'));
const CashbackStore = lazy(() => import('./pages/CashbackStore'));
const Contact = lazy(() => import('./pages/Contact'));
const Dashboard = lazy(() => import('./pages/Dashboard'));
const EarnAds = lazy(() => import('./pages/EarnAds'));
const Games = lazy(() => import('./pages/Games'));
const Missions = lazy(() => import('./pages/Missions'));
const Payments = lazy(() => import('./pages/Payments'));
const PointsHistory = lazy(() => import('./pages/PointsHistory'));
const Profile = lazy(() => import('./pages/Profile'));
const Ranking = lazy(() => import('./pages/Ranking'));
const Referrals = lazy(() => import('./pages/Referrals'));
const Shop = lazy(() => import('./pages/Shop'));
const Tournaments = lazy(() => import('./pages/Tournaments'));
const Contests = lazy(() => import('./pages/Contests'));
const AdminBanners = lazy(() => import('./pages/AdminBanners'));
const AdminAchievements = lazy(() => import('./pages/AdminAchievements'));
const RewardsCatalog = lazy(() => import('./pages/RewardsCatalog'));
const PartnerShop = lazy(() => import('./pages/PartnerShop'));
const PaidShop = lazy(() => import('./pages/PaidShop'));
const FinancialCenter = lazy(() => import('./pages/FinancialCenter'));
const Offerwall = lazy(() => import('./pages/Offerwall'));
const ResetPassword = lazy(() => import('./pages/ResetPassword'));
const About = lazy(() => import('./pages/About'));
const PrivacyPolicy = lazy(() => import('./pages/PrivacyPolicy'));
const TermsOfService = lazy(() => import('./pages/TermsOfService'));
const GameRulesHub = lazy(() => import('./pages/GameRulesHub'));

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
    "PartnerShop": PartnerShop,
    "PaidShop": PaidShop,
    "FinancialCenter": FinancialCenter,
    "Offerwall": Offerwall,
    "ResetPassword": ResetPassword,
    "About": About,
    "PrivacyPolicy": PrivacyPolicy,
    "TermsOfService": TermsOfService,
    "GameRulesHub": GameRulesHub,
}

export const pagesConfig = {
    mainPage: "LandingPage",
    Pages: PAGES,
    Layout: __Layout,
};
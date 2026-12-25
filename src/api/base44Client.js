import { supabase, getAnonKey } from '@/lib/supabase';
import { listMemberSiteSettings } from '@/lib/memberSiteSettings';
import { buildNotificationInsert } from '@/lib/notificationPayload';

const TABLE_MAP = {
  Achievement: 'achievements',
  AdReport: 'ad_reports',
  AdView: 'ad_views',
  Advertisement: 'advertisements',
  AdvertiserCampaign: 'advertiser_campaigns',
  BattlePass: 'battle_passes',
  CashbackTransaction: 'cashback_transactions',
  ContactMessage: 'contact_messages',
  EloHistory: 'elo_history',
  EmailCampaign: 'email_campaigns',
  EmailRead: 'email_reads',
  EmailTemplate: 'email_templates',
  FraudScore: 'fraud_scores',
  Friendship: 'friendships',
  GameBanner: 'game_banners',
  GameChat: 'game_chats',
  GameReport: 'game_reports',
  GameRoom: 'game_rooms',
  GameScore: 'game_scores',
  Invoice: 'invoices',
  JobApplication: 'job_applications',
  JobOffer: 'job_offers',
  MarketingIntegration: 'marketing_integrations',
  MembershipLevel: 'membership_levels',
  Mission: 'missions',
  Notification: 'notifications',
  NotificationSettings: 'notification_settings',
  PartnerProductRule: 'partner_product_rules',
  PartnerProgram: 'partner_programs',
  PartnerTransaction: 'partner_transactions',
  PaymentRequest: 'payment_requests',
  PointsHistory: 'points_history',
  ReferralBonus: 'referral_bonuses',
  ShopCategory: 'shop_categories',
  ShopOrder: 'shop_orders',
  ShopProduct: 'shop_products',
  PaidShopProduct: 'paid_shop_products',
  PaidShopOrder: 'paid_shop_orders',
  SiteSettings: 'site_settings',
  Tournament: 'tournaments',
  TournamentParticipant: 'tournament_participants',
  TrackingPixel: 'tracking_pixels',
  User: 'user_profiles',
  UserAchievement: 'user_achievements',
  UserBattlePass: 'user_battle_passes',
  UserMission: 'user_missions',
};

function parseSort(sortStr) {
  if (!sortStr) return { column: 'created_date', ascending: true };
  const desc = sortStr.startsWith('-');
  const column = desc ? sortStr.slice(1) : sortStr;
  return { column, ascending: !desc };
}

const DEFAULT_LIST_LIMIT = 100;

const USER_PROFILE_PUBLIC_COLUMNS =
  'id, display_name, login, avatar_emoji, avatar_url, active_frame, games_won, games_played, elo_rating, current_league, season_peak_elo, referral_code, first_name, last_name, is_advertiser, created_date';

const USER_PROFILE_ADMIN_COLUMNS = [
  USER_PROFILE_PUBLIC_COLUMNS,
  'points_balance, total_points_earned, total_withdrawn, membership_level, is_moderator, is_blocked, chat_blocked, fraud_score, phone_number, date_of_birth, street_address, postal_code, city, country, company_name, company_nip, company_address, advertiser_plan, advertiser_balance, advertiser_entity_type, billing_email, referred_by, referred_by_level2, referred_by_level3, referral_count, bank_account_number, paypal_email, crypto_address, preferred_payout_method, invoices_enabled, ads_viewed, promo_codes, updated_date',
].join(', ');

// Jawne kolumny zamiast select('*') — szczególnie tabele z danymi użytkowników.
const TABLE_COLUMNS = {
  partner_programs:
    'id, name, description, commission_rate, commission_type, status, network, tracking_url, created_by, created_date, updated_date, slug, api_url, is_enabled, points_multiplier, default_points_per_action, admin_notes',
  site_settings: 'id, setting_key, setting_value, setting_type, category, description',
  game_rooms:
    'id, game_type, status, game_mode, bet_points, is_private, max_players, player1_id, player2_id, player1_name, player2_name, player1_login, player2_login, player1_elo, player2_elo, winner_id, created_by, created_date, updated_date, current_turn, chat_enabled, time_per_move, point_limit',
  game_banners:
    'id, title, description, image_url, target_url, is_active, sort_order, display_duration, created_date, updated_date',
  user_profiles: USER_PROFILE_PUBLIC_COLUMNS,
  user_achievements:
    'id, user_id, achievement_id, unlocked_date, reward_claimed, progress, created_date, updated_date',
  fraud_scores: 'id, user_id, score, reason, created_date, updated_date',
  points_history:
    'id, user_id, amount, type, description, created_date, reference_id, updated_date',
  cashback_transactions:
    'id, user_id, status, amount, shop_name, order_id, created_date, updated_date',
  notifications:
    'id, user_id, title, message, type, is_read, link, reference_id, reference_type, priority, user_email, created_date, updated_date',
};

let moderatorCache = { value: null, at: 0 };

async function currentUserId() {
  const { data } = await supabase.auth.getUser();
  return data?.user?.id ?? null;
}

async function isModerator() {
  if (Date.now() - moderatorCache.at < 30_000 && moderatorCache.value !== null) {
    return moderatorCache.value;
  }
  const uid = await currentUserId();
  if (!uid) {
    moderatorCache = { value: false, at: Date.now() };
    return false;
  }
  const { data } = await supabase
    .from('user_profiles')
    .select('is_moderator')
    .eq('id', uid)
    .maybeSingle();
  const value = !!data?.is_moderator;
  moderatorCache = { value, at: Date.now() };
  return value;
}

async function selectColumnsForTable(table) {
  if (table === 'user_profiles') {
    return (await isModerator()) ? USER_PROFILE_ADMIN_COLUMNS : USER_PROFILE_PUBLIC_COLUMNS;
  }
  if (TABLE_COLUMNS[table]) {
    return TABLE_COLUMNS[table];
  }
  return '*';
}

function capLimit(limit, max = DEFAULT_LIST_LIMIT) {
  if (limit == null || limit === '') return max;
  const n = Number(limit);
  if (!Number.isFinite(n) || n < 1) return max;
  return Math.min(Math.floor(n), max);
}

async function assertEntityRead(table, mode, filters = {}, limit) {
  const mod = await isModerator();
  const uid = await currentUserId();

  if (table === 'user_profiles') {
    if (!mod && mode === 'filter' && filters.id && filters.id !== uid) {
      // Publiczny podgląd pojedynczego profilu (ranking, gra) — limit 1.
      return capLimit(limit ?? 1, 5);
    }
    return capLimit(limit, mod ? 500 : 100);
  }

  if (table === 'user_achievements') {
    if (!mod) {
      if (mode === 'list') throw new Error('Osiągnięcia wymagają filtra user_id.');
      if (filters.user_id !== uid) {
        throw new Error('Brak dostępu do osiągnięć innego użytkownika.');
      }
    }
    return capLimit(limit, 200);
  }

  if (table === 'fraud_scores' && !mod) {
    throw new Error('Brak dostępu do wyników antyfraudowych.');
  }

  if (table === 'points_history' && !mod) {
    if (mode === 'list') throw new Error('Historia netpunktów wymaga filtra user_id.');
    if (filters.user_id !== uid) {
      throw new Error('Brak dostępu do historii innego użytkownika.');
    }
  }

  return capLimit(limit, mod ? 500 : DEFAULT_LIST_LIMIT);
}

async function assertEntityWrite(table, operation, { id, payload } = {}) {
  const mod = await isModerator();
  const uid = await currentUserId();

  if (table === 'user_profiles') {
    if (operation === 'create' || operation === 'delete') {
      throw new Error('Profil użytkownika nie może być tworzony ani usuwany z poziomu aplikacji.');
    }
    if (operation === 'update' && !mod) {
      throw new Error('Aktualizuj profil przez auth.updateMe().');
    }
    return;
  }

  if (table === 'user_achievements') {
    if (operation === 'delete' && !mod) {
      throw new Error('Nie można usuwać osiągnięć z poziomu aplikacji.');
    }
    if (operation === 'update' && !mod) {
      const keys = Object.keys(payload ?? {}).filter((k) => k !== 'updated_date');
      if (keys.length !== 1 || keys[0] !== 'reward_claimed') {
        throw new Error('Dozwolona jest wyłącznie zmiana reward_claimed.');
      }
      const { data: row, error } = await supabase
        .from('user_achievements')
        .select('user_id')
        .eq('id', id)
        .maybeSingle();
      if (error) throw error;
      if (row?.user_id !== uid) {
        throw new Error('Brak dostępu do tego osiągnięcia.');
      }
    }
  }
}

function buildEntityClient(entityName) {
  const table = TABLE_MAP[entityName];
  if (!table) throw new Error(`Nieznana kolekcja danych: ${entityName}`);

  return {
    async list(sort, limit) {
      const effectiveLimit = await assertEntityRead(table, 'list', {}, limit);
      const cols = await selectColumnsForTable(table);
      const { column, ascending } = parseSort(sort);
      let query = supabase.from(table).select(cols).order(column, { ascending });
      query = query.limit(effectiveLimit);
      const { data, error } = await query;
      if (error) throw error;
      return data ?? [];
    },

    async filter(filters = {}, sort, limit) {
      const effectiveLimit = await assertEntityRead(table, 'filter', filters, limit);
      const cols = await selectColumnsForTable(table);
      const { column, ascending } = parseSort(sort);
      let query = supabase.from(table).select(cols);
      for (const [key, value] of Object.entries(filters)) {
        if (value !== undefined && value !== null) {
          query = query.eq(key, value);
        }
      }
      query = query.order(column, { ascending }).limit(effectiveLimit);
      const { data, error } = await query;
      if (error) throw error;
      return data ?? [];
    },

    async get(id) {
      const cols = await selectColumnsForTable(table);
      if (table === 'user_profiles') {
        await assertEntityRead(table, 'filter', { id }, 1);
      }
      const { data, error } = await supabase
        .from(table)
        .select(cols)
        .eq('id', id)
        .single();
      if (error) throw error;
      return data;
    },

    async create(payload) {
      await assertEntityWrite(table, 'create', { payload });
      const cols = await selectColumnsForTable(table);
      const { data: authData } = await supabase.auth.getUser();
      const userId = authData?.user?.id;
      const now = new Date().toISOString();
      let rowPayload = payload;
      if (table === 'notifications') {
        rowPayload = buildNotificationInsert({
          userId: payload.user_id,
          userEmail: payload.user_email,
          type: payload.type,
          title: payload.title,
          message: payload.message,
          referenceId: payload.reference_id,
          referenceType: payload.reference_type,
          priority: payload.priority,
          isRead: payload.is_read,
        });
      }
      const row = {
        ...rowPayload,
        created_date: now,
        updated_date: now,
        ...(userId ? { created_by: userId } : {}),
      };
      const { data, error } = await supabase
        .from(table)
        .insert(row)
        .select(cols)
        .single();
      if (error) throw error;
      return data;
    },

    async update(id, payload) {
      await assertEntityWrite(table, 'update', { id, payload });
      const cols = await selectColumnsForTable(table);
      const { data, error } = await supabase
        .from(table)
        .update({ ...payload, updated_date: new Date().toISOString() })
        .eq('id', id)
        .select(cols)
        .single();
      if (error) throw error;
      return data;
    },

    async delete(id) {
      await assertEntityWrite(table, 'delete', { id });
      const { error } = await supabase.from(table).delete().eq('id', id);
      if (error) throw error;
      return { id };
    },

    subscribe(callback) {
      const eventTypeMap = { INSERT: 'create', UPDATE: 'update', DELETE: 'delete' };
      const channel = supabase
        .channel(`${table}_rt_${Date.now()}`)
        .on('postgres_changes', { event: '*', schema: 'public', table }, (payload) => {
          const row = payload.new || payload.old || {};
          callback({
            id: row.id,
            type: eventTypeMap[payload.eventType] ?? payload.eventType?.toLowerCase() ?? 'update',
            data: row,
          });
        })
        .subscribe();
      return () => supabase.removeChannel(channel);
    },
  };
}

const entitiesProxy = new Proxy({}, {
  get(_, entityName) {
    if (entityName === 'SiteSettings') {
      const base = buildEntityClient('SiteSettings');
      return {
        ...base,
        list: (sort) => listMemberSiteSettingsSorted(sort),
        filter: (filters, sort, limit) =>
          filterMemberSiteSettings(filters, sort, limit),
      };
    }
    return buildEntityClient(entityName);
  },
});

async function listMemberSiteSettingsSorted(sort) {
  const rows = await listMemberSiteSettings();
  if (!sort) return rows;
  const { column, ascending } = parseSort(sort);
  return [...rows].sort((a, b) => {
    const av = a[column];
    const bv = b[column];
    if (av === bv) return 0;
    if (av == null) return ascending ? -1 : 1;
    if (bv == null) return ascending ? 1 : -1;
    return (av < bv ? -1 : 1) * (ascending ? 1 : -1);
  });
}

async function filterMemberSiteSettings(filters = {}, sort, limit) {
  let rows = await listMemberSiteSettings();
  for (const [key, value] of Object.entries(filters)) {
    if (value !== undefined && value !== null) {
      rows = rows.filter((row) => row[key] === value);
    }
  }
  if (sort) {
    const { column, ascending } = parseSort(sort);
    rows = [...rows].sort((a, b) => {
      const av = a[column];
      const bv = b[column];
      if (av === bv) return 0;
      if (av == null) return ascending ? -1 : 1;
      if (bv == null) return ascending ? 1 : -1;
      return (av < bv ? -1 : 1) * (ascending ? 1 : -1);
    });
  }
  if (limit) rows = rows.slice(0, limit);
  return rows;
}

const auth = {
  async me() {
    const { data: authData, error: authError } = await supabase.auth.getUser();
    if (authError || !authData?.user) throw new Error('Brak zalogowanego użytkownika.');

    const { data: profilePayload, error: profileError } = await supabase.rpc(
      'get_current_member_profile',
    );

    let profile = profilePayload && typeof profilePayload === 'object' ? profilePayload : null;

    if (profileError || !profile) {
      const meProfileColumns = [
        USER_PROFILE_PUBLIC_COLUMNS,
        'points_balance, total_points_earned, total_withdrawn, membership_level',
        'is_moderator, is_blocked, chat_blocked',
      ].join(', ');

      const { data: row, error: rowError } = await supabase
        .from('user_profiles')
        .select(meProfileColumns)
        .eq('id', authData.user.id)
        .maybeSingle();

      if (rowError) {
        console.error('user_profiles read failed:', rowError);
        throw rowError;
      }
      profile = row;
    }

    return {
      id: authData.user.id,
      email: profile?.email || authData.user.email,
      full_name:
        profile?.display_name
        || authData.user.user_metadata?.full_name
        || authData.user.email?.split('@')[0],
      role: profile?.is_moderator ? 'admin' : 'user',
      ...(profile || {}),
    };
  },

  async updateMe(updates) {
    const { data: authData } = await supabase.auth.getUser();
    if (!authData?.user) throw new Error('Brak zalogowanego użytkownika.');
    const { data, error } = await supabase.rpc('update_member_profile', {
      p_patch: updates ?? {},
    });
    if (error) throw error;
    return data;
  },

  // Rewards are claimed through claim_reward(), which resolves or caps the
  // amount server-side. The browser can no longer choose how many points it
  // receives.
  async awardPoints(amount, type = null, description = null, referenceId = null) {
    const allowed = ['mission', 'achievement', 'tournament_refund'];
    if (!type || !allowed.includes(type)) {
      throw new Error('Nieobsługiwany typ nagrody.');
    }
    const { data, error } = await supabase.rpc('claim_reward', {
      p_source: type,
      p_amount: null,
      p_description: description,
      p_reference_id: referenceId,
    });
    if (error) throw error;
    return data;
  },

  // The recipient and the bonus amount are both determined server-side from the
  // ad view; the browser only names which view it completed.
  async awardReferralBonus(adViewId) {
    const { data: session } = await supabase.auth.getSession();
    const { callEdgeFunction } = await import('@/lib/functionsHttp');
    const json = await callEdgeFunction('/functions/v1/proxy-award-referral-bonus', {
      method: 'POST',
      token: session?.session?.access_token,
      body: { ad_view_id: adViewId },
    });
    return json.data;
  },

  async logout() {
    await supabase.auth.signOut();
    window.location.href = '/login';
  },

  redirectToLogin(returnUrl) {
    const from = returnUrl ? `?from=${encodeURIComponent(returnUrl)}` : '';
    window.location.href = `/login${from}`;
  },
};

const ai = {
  async generateText() { return { text: 'AI feature requires configuration.' }; },
  async analyze() { return { result: null, message: 'AI analysis requires configuration.' }; },
  async predict() { return { prediction: null, confidence: 0 }; },
  async generateAd(params) {
    return { title: params?.name || 'Nowa reklama', description: 'Opis automatyczny.', cta: 'Kliknij' };
  },
  async optimizeBid(params) {
    return { recommended_bid: params?.current_bid || 10, reasoning: 'Brak danych AI.' };
  },
};

const appLogs = { logUserInApp: async () => {} };

async function signedUploadUrl(filePath) {
  const { data, error } = await supabase.storage.from('netpunkt').createSignedUrl(filePath, 3600);
  if (error) throw error;
  return data.signedUrl;
}

const ALLOWED_UPLOAD_EXT = new Set(['jpg', 'jpeg', 'png', 'gif', 'webp']);

async function userScopedAvatarPath(file) {
  const { data: { user } } = await supabase.auth.getUser();
  if (!user?.id) throw new Error('Unauthorized');
  return user.id;
}

const storage = {
  async uploadFile(file) {
    const userId = await userScopedAvatarPath(file);
    const ext = (file.name.split('.').pop() || '').toLowerCase();
    if (!ALLOWED_UPLOAD_EXT.has(ext)) throw new Error('Unsupported file type');
    const filePath = `avatars/${userId}/${Date.now()}.${ext}`;
    const { error } = await supabase.storage.from('netpunkt').upload(filePath, file, { upsert: true });
    if (error) throw error;
    return { url: await signedUploadUrl(filePath) };
  },
};

const integrations = {
  Core: {
    async InvokeLLM(params) {
      const { data: session } = await supabase.auth.getSession();
      const token = session?.session?.access_token;
      if (!token) {
        throw new Error('Zaloguj się, aby użyć generowania AI.');
      }
      const base = (import.meta.env.VITE_SUPABASE_URL || '').replace(/\/$/, '');
      const res = await fetch(`${base}/functions/v1/proxy-invoke-llm`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
          apikey: getAnonKey(),
        },
        body: JSON.stringify({
          prompt: params?.prompt ?? '',
          response_json_schema: params?.response_json_schema ?? null,
          admin_only: params?.admin_only === true,
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(json.error || 'Nie udało się wygenerować treści AI.');
      }
      return json.data ?? json;
    },

    async SendEmail(params) {
      const { data: session } = await supabase.auth.getSession();
      const token = session?.session?.access_token;
      if (!token) {
        return { success: false, error: 'Brak sesji — zaloguj się ponownie.' };
      }
      const base = (import.meta.env.VITE_SUPABASE_URL || '').replace(/\/$/, '');
      const res = await fetch(`${base}/functions/v1/proxy-send-email`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
          apikey: getAnonKey(),
        },
        body: JSON.stringify({
          to: params?.to,
          subject: params?.subject,
          body: params?.body,
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        return {
          success: false,
          configured: json.configured !== false,
          error: json.error || 'Nie udało się wysłać wiadomości e-mail.',
        };
      }
      return json;
    },

    async UploadFile(params) {
      const file = params?.file;
      if (!file) return { file_url: null };
      let userId;
      try {
        userId = await userScopedAvatarPath(file);
      } catch {
        return { file_url: null };
      }
      const ext = (file.name?.split('.').pop() ?? '').toLowerCase();
      if (!ALLOWED_UPLOAD_EXT.has(ext)) {
        console.warn('UploadFile: unsupported extension', ext);
        return { file_url: null };
      }
      const filePath = `avatars/${userId}/${Date.now()}.${ext}`;
      const { error } = await supabase.storage.from('netpunkt').upload(filePath, file, { upsert: true });
      if (error) {
        console.warn('UploadFile error:', error.message);
        return { file_url: null };
      }
      try {
        return { file_url: await signedUploadUrl(filePath) };
      } catch (signError) {
        console.warn('UploadFile signed URL error:', signError.message);
        return { file_url: null };
      }
    },
  },
};

// Calls a server-side function. Used for operations whose outcome must be
// computed by the server rather than trusted from the browser.
async function rpc(name, params) {
  const { data, error } = await supabase.rpc(name, params);
  if (error) throw error;
  return data;
}

export const base44 = { entities: entitiesProxy, auth, ai, appLogs, storage, integrations, rpc };

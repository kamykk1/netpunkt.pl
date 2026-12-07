import { supabase, getAnonKey } from '@/lib/supabase';
import { listMemberSiteSettings } from '@/lib/memberSiteSettings';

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

// Tables holding credentials the browser must never receive. Reads are limited
// to the columns the interface actually needs, so the secret columns are never
// requested (the database also refuses them).
const TABLE_COLUMNS = {
  partner_programs:
    'id, name, description, commission_rate, commission_type, status, network, tracking_url, created_by, created_date, updated_date, slug, api_url, is_enabled, points_multiplier, default_points_per_action',
  site_settings: 'id, setting_key, setting_value, setting_type, category, description',
  game_rooms:
    'id, game_type, status, game_mode, bet_points, is_private, max_players, player1_id, player2_id, player1_name, player2_name, player1_login, player2_login, player1_elo, player2_elo, winner_id, created_by, created_date, updated_date, current_turn, chat_enabled, time_per_move, point_limit',
};

function buildEntityClient(entityName) {
  const table = TABLE_MAP[entityName];
  if (!table) throw new Error(`Nieznana kolekcja danych: ${entityName}`);
  const cols = TABLE_COLUMNS[table] || '*';

  return {
    async list(sort) {
      const { column, ascending } = parseSort(sort);
      const { data, error } = await supabase
        .from(table)
        .select(cols)
        .order(column, { ascending });
      if (error) throw error;
      return data ?? [];
    },

    async filter(filters = {}, sort, limit) {
      const { column, ascending } = parseSort(sort);
      let query = supabase.from(table).select(cols);
      for (const [key, value] of Object.entries(filters)) {
        if (value !== undefined && value !== null) {
          query = query.eq(key, value);
        }
      }
      query = query.order(column, { ascending });
      if (limit) query = query.limit(limit);
      const { data, error } = await query;
      if (error) throw error;
      return data ?? [];
    },

    async get(id) {
      const { data, error } = await supabase
        .from(table)
        .select(cols)
        .eq('id', id)
        .single();
      if (error) throw error;
      return data;
    },

    async create(payload) {
      const { data: authData } = await supabase.auth.getUser();
      const userId = authData?.user?.id;
      const now = new Date().toISOString();
      const row = {
        ...payload,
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

    const { data: profile } = await supabase
      .from('user_profiles')
      .select('*')
      .eq('id', authData.user.id)
      .maybeSingle();

    return {
      id: authData.user.id,
      email: authData.user.email,
      full_name: profile?.display_name || authData.user.user_metadata?.full_name || authData.user.email?.split('@')[0],
      // Role is read from the database profile, NOT from JWT user_metadata (prevents client-side escalation)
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
    const res = await fetch(`${import.meta.env.VITE_SUPABASE_URL}/functions/v1/proxy-award-referral-bonus`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${session?.session?.access_token}`,
        apikey: getAnonKey(),
      },
      body: JSON.stringify({ ad_view_id: adViewId }),
    });
    const json = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error('Nie udało się przyznać bonusu za polecenie.');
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

const storage = {
  async uploadFile(file) {
    const ext = file.name.split('.').pop();
    const filePath = `uploads/${Date.now()}.${ext}`;
    const { error } = await supabase.storage.from('netpunkt').upload(filePath, file);
    if (error) throw error;
    return { url: await signedUploadUrl(filePath) };
  },
};

const integrations = {
  Core: {
    async InvokeLLM(params) {
      console.warn('InvokeLLM: AI integration not configured.');
      const schema = params?.response_json_schema;
      if (schema) {
        const result = {};
        for (const key of Object.keys(schema?.properties || {})) result[key] = null;
        return result;
      }
      return { text: params?.prompt ? 'AI odpowiedź niedostępna.' : '' };
    },

    async SendEmail(params) {
      console.warn('SendEmail: Email integration not configured.', params?.to);
      return { success: true, messageId: `mock_${Date.now()}` };
    },

    async UploadFile(params) {
      const file = params?.file;
      if (!file) return { file_url: null };
      const ext = file.name?.split('.').pop() ?? 'bin';
      const filePath = `uploads/${Date.now()}.${ext}`;
      const { error } = await supabase.storage.from('netpunkt').upload(filePath, file);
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

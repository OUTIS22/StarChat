import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const SUPABASE_URL = 'https://zayzsvignpyquggultpe.supabase.co';
const SUPABASE_PUBLISHABLE_KEY = 'sb_publishable_mTVri68m-bbs4l3BvVSBEw_bomyvElV';

export const supabase = createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, {
  auth: {
    persistSession: true,
    autoRefreshToken: true,
  },
});
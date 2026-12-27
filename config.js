// Public settings only. The "publishable" key is designed to be public (Row Level Security protects the data).
// NEVER put a service_role key or database password in this repository.
window.QADISTU_CONFIG = {
  prod:    { url: "https://ldslluajaktiommhkiep.supabase.co", anonKey: "sb_publishable_hg2FAdlJuK5gUfAsXnbCOg_Mh4N79Of" },
  staging: null   // optional: a second Supabase project for testing, same shape as prod
};

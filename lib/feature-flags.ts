// Features we have that the client's demo does not show. They are kept in the code and switched off.
// To turn one on, change its value to true and redeploy.
// The SIL/SDA registration block is a Backend rule: set ENABLE_SIL_SDA_REGISTRATION_BLOCK=true there.
export const PROVIDER_EXTRAS: {
  blockAndReport: boolean;
  replacementAndPublishExternally: boolean;
  workerLoginAndRemove: boolean;
  branchWorkTransfer: boolean;
  offersToAnswer: boolean;
  externalDirectOffer: boolean;
  multiplePropertyPhotos: boolean;
  notificationPreferences: boolean;
} = {
  /** Block, Report and Hide conversation. */
  blockAndReport: false,
  /** "Replacement workflow" and "Publish externally" on a staffing request. */
  replacementAndPublishExternally: false,
  /** "Add worker with login" and "Remove" for team members. */
  workerLoginAndRemove: false,
  /** Move a Branch's active work to another Branch while deactivating it. */
  branchWorkTransfer: false,
  /** "Offers to answer" on Service starts and the dashboard. */
  offersToAnswer: false,
  /** "Send direct offer" on each external and saved worker card. */
  externalDirectOffer: false,
  /** Up to 6 photos on a housing vacancy instead of one. */
  multiplePropertyPhotos: false,
  /** "Notification preferences" panel on the Provider notifications page. */
  notificationPreferences: false,
};

// Support Coordinator request page follows the Option A booking-flow PDF. The shared legacy page stays behind this flag.
export const COORDINATOR_EXTRAS: { legacyRequestPage: boolean } = { legacyRequestPage: false };

// Participant extras the Participant demo does not show. Same rule: kept, switched off.
export const PARTICIPANT_EXTRAS: {
  publishFromDraftList: boolean;
  legacyRequestPage: boolean;
  quickScheduleInWizard: boolean;
  sharePhoneInWizard: boolean;
} = {
  /** "Publish" straight from the Draft requests list (the demo offers Continue draft and Remove draft). */
  publishFromDraftList: false,
  /** The earlier request page (meet-and-greet, change requests, running late, incidents, pause/extend/rebroadcast). */
  legacyRequestPage: false,
  /** "Quick schedule" buttons on the posting wizard When step (the Participant demo has none). */
  quickScheduleInWizard: false,
  /** "Share my phone number" tick on the posting wizard Where step (the Participant demo has none). */
  sharePhoneInWizard: false,
};

// Support Worker extras the Support Worker demo does not show. Same rule: kept, switched off.
export const WORKER_EXTRAS: {
  legacyFindWork: boolean;
  legacyRequestPage: boolean;
  legacyInvitations: boolean;
  managedExtraMenu: boolean;
  alertPreferencesForm: boolean;
  calendarSupportList: boolean;
  checksBanner: boolean;
} = {
  /** The earlier "Find Work" page with the filter sidebar (gender, rate, distance, time of day and so on). */
  legacyFindWork: false,
  /** The earlier shared request page for workers (structured proposal, running-late minutes, incidents, private note). */
  legacyRequestPage: false,
  /** The earlier invitation cards with Accept and Decline on the list. */
  legacyInvitations: false,
  /** Availability and Help & Safety in the Provider-managed worker's menu (the demo shows neither). */
  managedExtraMenu: false,
  /** The earlier "Settings & help" alert preferences form, in place of the demo's "Account settings" hub. */
  alertPreferencesForm: false,
  /** "Support list" under the Support Worker calendar week. */
  calendarSupportList: false,
  /** "Complete your worker checks" on the dashboard. Documents are submit-only, so nothing is restricted. */
  checksBanner: false,
};

// Plan Manager extras the Plan Manager demo does not show. Same rule: kept, switched off.
export const PM_EXTRAS: {
  legacyNetworkPages: boolean;
  legacyAccountPages: boolean;
} = {
  /** The earlier Find workers, Saved professionals, Load board and Job alerts pages for Plan Managers. */
  legacyNetworkPages: false,
  /** The earlier full Plan Manager business profile form and the shared Settings page. */
  legacyAccountPages: false,
};

// Messaging (inbox, chat icons, per-job message threads) is hidden everywhere for now. Code, routes and Backend stay;
// set to true and redeploy to bring it back. When false: nav/top-bar links and in-page Message links are hidden, /messages
// redirects to the dashboard (see app/globals.css [data-messaging="off"]).
export const MESSAGING_ENABLED = false;

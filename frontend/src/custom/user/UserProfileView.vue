<template>
  <AppLayout>
    <div class="inv-cockpit">
      <header class="inv-cockpit-head">
        <h1 class="inv-cockpit-title">个人设置与安全凭证</h1>
      </header>
      <div
        data-testid="profile-shell"
        class="inv-profile-shell grid grid-cols-1 gap-5 xl:grid-cols-12"
        :class="{
          'hide-linuxdo': !linuxdoOAuthEnabled,
          'hide-dingtalk': !dingtalkOAuthEnabled,
          'hide-oidc': !oidcOAuthEnabled,
          'hide-wechat': !wechatOAuthEnabled,
        }"
      >
        <div class="min-w-0 space-y-5 xl:col-span-5">
          <ProfileInfoCard
            :user="user"
            :linuxdo-enabled="linuxdoOAuthEnabled"
            :dingtalk-enabled="dingtalkOAuthEnabled"
            :oidc-enabled="oidcOAuthEnabled"
            :oidc-provider-name="oidcOAuthProviderName"
            :wechat-enabled="wechatOAuthEnabled"
            :wechat-open-enabled="wechatOAuthOpenEnabled"
            :wechat-mp-enabled="wechatOAuthMPEnabled"
          />
          <section v-if="contactInfo" class="inv-bento-card inv-contact">
            <h2 class="inv-bento-title"><Icon name="chat" size="sm" />{{ t('common.contactSupport') }}</h2>
            <p class="mt-2 whitespace-pre-line break-words text-sm">{{ contactInfo }}</p>
          </section>
          <ProfileBalanceNotifyCard
            v-if="user && balanceLowNotifyEnabled"
            :enabled="user.balance_notify_enabled ?? true"
            :threshold="user.balance_notify_threshold ?? null"
            :extra-emails="user.balance_notify_extra_emails ?? []"
            :system-default-threshold="systemDefaultThreshold"
            :user-email="user.email"
          />
        </div>
        <div class="min-w-0 space-y-5 xl:col-span-7">
          <ProfilePasswordForm />
          <ProfileTotpCard />
          <ProfilePasskeyCard :enabled="passkeyEnabled" />
        </div>
      </div>
    </div>
  </AppLayout>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { Icon } from '@/components/icons'
import AppLayout from '@/components/layout/AppLayout.vue'
import ProfileBalanceNotifyCard from '@/components/user/profile/ProfileBalanceNotifyCard.vue'
import ProfileInfoCard from '@/components/user/profile/ProfileInfoCard.vue'
import ProfilePasswordForm from '@/components/user/profile/ProfilePasswordForm.vue'
import ProfileTotpCard from '@/components/user/profile/ProfileTotpCard.vue'
import ProfilePasskeyCard from '@/components/user/profile/ProfilePasskeyCard.vue'
import { isWeChatWebOAuthEnabled } from '@/api/auth'
import { useAppStore } from '@/stores/app'
import { useAuthStore } from '@/stores/auth'

const { t } = useI18n()
const appStore = useAppStore()
const authStore = useAuthStore()
const user = computed(() => authStore.user)

const contactInfo = ref('')
const balanceLowNotifyEnabled = ref(false)
const systemDefaultThreshold = ref(0)
const linuxdoOAuthEnabled = ref(false)
const dingtalkOAuthEnabled = ref(false)
const wechatOAuthEnabled = ref(false)
const wechatOAuthOpenEnabled = ref<boolean | undefined>(undefined)
const wechatOAuthMPEnabled = ref<boolean | undefined>(undefined)
const oidcOAuthEnabled = ref(false)
const oidcOAuthProviderName = ref('OIDC')
const passkeyEnabled = ref(false)

onMounted(async () => {
  const profileRefresh = authStore.refreshUser().catch((error) => {
    console.error('Failed to refresh profile:', error)
  })

  const settingsLoad = appStore.fetchPublicSettings()
    .then((settings) => {
      if (!settings) {
        return
      }
      contactInfo.value = settings.contact_info || ''
      balanceLowNotifyEnabled.value = settings.balance_low_notify_enabled ?? false
      systemDefaultThreshold.value = settings.balance_low_notify_threshold ?? 0
      linuxdoOAuthEnabled.value = settings.linuxdo_oauth_enabled ?? false
      dingtalkOAuthEnabled.value = settings.dingtalk_oauth_enabled ?? false
      wechatOAuthEnabled.value = isWeChatWebOAuthEnabled(settings)
      wechatOAuthOpenEnabled.value = typeof settings.wechat_oauth_open_enabled === 'boolean'
        ? settings.wechat_oauth_open_enabled
        : undefined
      wechatOAuthMPEnabled.value = typeof settings.wechat_oauth_mp_enabled === 'boolean'
        ? settings.wechat_oauth_mp_enabled
        : undefined
      oidcOAuthEnabled.value = settings.oidc_oauth_enabled ?? false
      oidcOAuthProviderName.value = settings.oidc_oauth_provider_name || 'OIDC'
      passkeyEnabled.value = settings.passkey_enabled === true
    })
    .catch((error) => {
      console.error('Failed to load settings:', error)
    })

  await Promise.all([profileRefresh, settingsLoad])
})
</script>

<style scoped>
.inv-contact {
  background: var(--inv-accent-soft);
  border-color: var(--inv-accent-border);
}
.inv-contact .inv-bento-title { color: var(--inv-accent); }

/* 收敛上游 ProfileInfoCard 顶部黄调暖渐变，并自动隐藏未启用的第三方未绑定方式 */
.inv-profile-shell :deep([data-testid="profile-overview-hero"]) {
  background-image: none !important;
  background-color: var(--inv-stage-bg) !important;
  border-color: var(--inv-border) !important;
}
.inv-profile-shell :deep([data-testid="profile-overview-hero"] [data-testid^="profile-overview-metric-"]) {
  background-color: var(--inv-surface-subtle) !important;
  border: 1px solid var(--inv-border) !important;
  box-shadow: none !important;
}
.inv-profile-shell.hide-linuxdo :deep([data-testid="profile-auth-bindings-panel"] > div > div > div:has(.badge-gray[data-testid="profile-binding-linuxdo-status"])),
.inv-profile-shell.hide-dingtalk :deep([data-testid="profile-auth-bindings-panel"] > div > div > div:has(.badge-gray[data-testid="profile-binding-dingtalk-status"])),
.inv-profile-shell.hide-oidc :deep([data-testid="profile-auth-bindings-panel"] > div > div > div:has(.badge-gray[data-testid="profile-binding-oidc-status"])),
.inv-profile-shell.hide-wechat :deep([data-testid="profile-auth-bindings-panel"] > div > div > div:has(.badge-gray[data-testid="profile-binding-wechat-status"])) {
  display: none;
}
</style>

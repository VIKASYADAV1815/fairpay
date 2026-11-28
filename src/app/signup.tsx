import { useState } from 'react';
import {
  View,
  Text,
  TextInput,
  StyleSheet,
  Pressable,
  Alert,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  Modal,
  Animated,
  LayoutAnimation,
  UIManager,
} from 'react-native';
import { router } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { FairpayLogo } from '@/components/FairpayLogo';
import { PrimaryButton } from '@/components/PrimaryButton';
import { PaymentBrandLogo } from '@/components/PaymentBrandLogo';
import { COUNTRY_CODES, detectDeviceCountry, type CountryCode } from '@/lib/countryCodes';
import { getPaymentRailsForCountry, type PayRail } from '@/lib/payments';
import { useColors, useThemeStore } from '@/store/theme';
import { useAuthStore } from '@/store/auth';
import { supabase, isSupabaseConfigured } from '@/lib/supabase';
import { isAnonymousSession, loadProfile, startEmailUpgrade } from '@/lib/account';
import { useTripStore } from '@/store/trips';
import { space, radius } from '@/theme/tokens';

if (Platform.OS === 'android' && UIManager.setLayoutAnimationEnabledExperimental) {
  UIManager.setLayoutAnimationEnabledExperimental(true);
}

type AuthMode = 'signup' | 'login';

export default function SignupScreen() {
  const insets = useSafeAreaInsets();
  const c = useColors();
  const darkMode = useThemeStore((s) => s.darkMode);

  // Default to Sign Up as requested
  const [mode, setMode] = useState<AuthMode>('signup');
  const [loading, setLoading] = useState(false);

  // Animated sliding tab indicator
  const [tabContainerWidth, setTabContainerWidth] = useState(0);
  const [indicatorAnim] = useState(() => new Animated.Value(0)); // 0: signup, 1: login

  // Form State
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [selectedCountry, setSelectedCountry] = useState<CountryCode>(() => detectDeviceCountry());
  const [countryPickerVisible, setCountryPickerVisible] = useState(false);
  const [selectedRail, setSelectedRail] = useState<PayRail>(() => {
    const rails = getPaymentRailsForCountry(detectDeviceCountry().code);
    return rails[0]?.rail ?? 'phonepe';
  });
  const [upiId, setUpiId] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  // Forgot Password State
  const [forgotModalVisible, setForgotModalVisible] = useState(false);
  const [resetEmail, setResetEmail] = useState('');
  const [resetLoading, setResetLoading] = useState(false);

  const switchMode = (newMode: AuthMode) => {
    if (newMode === mode) return;
    LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
    setMode(newMode);
    Animated.spring(indicatorAnim, {
      toValue: newMode === 'signup' ? 0 : 1,
      tension: 65,
      friction: 11,
      useNativeDriver: true,
    }).start();
  };

  const handleAuth = async () => {
    const cleanEmail = email.trim().toLowerCase();
    if (!cleanEmail || !cleanEmail.includes('@')) {
      Alert.alert('Invalid Email', 'Please enter a valid email address.');
      return;
    }

    if (!password || password.length < 6) {
      Alert.alert('Password Too Short', 'Password must be at least 6 characters.');
      return;
    }

    if (mode === 'signup' && !name.trim()) {
      Alert.alert('Name Required', 'Please enter your full name.');
      return;
    }

    if (!isSupabaseConfigured()) {
      Alert.alert('Not available', 'Accounts need an internet connection.');
      return;
    }

    try {
      setLoading(true);

      if (mode === 'login') {
        // Logging into another account replaces this phone's guest account.
        const guestGroups = useTripStore.getState().trips.length;
        const replacingGuest = guestGroups > 0 && (await isAnonymousSession());
        if (replacingGuest) {
          const go = await new Promise<boolean>((resolve) =>
            Alert.alert(
              'Switch account?',
              `You have ${guestGroups} group${guestGroups === 1 ? '' : 's'} on this phone without an account. Logging in to a different account will hide them. To keep them, use "Sign up" instead — it saves this account with your email.`,
              [
                { text: 'Cancel', style: 'cancel', onPress: () => resolve(false) },
                { text: 'Log in anyway', style: 'destructive', onPress: () => resolve(true) },
              ],
            ),
          );
          if (!go) return;
        }
        const { data: pwdData, error: pwdError } = await supabase.auth.signInWithPassword({
          email: cleanEmail,
          password,
        });

        if (pwdError) throw pwdError;
        // clear the guest's data only once the new login has actually worked
        if (replacingGuest) {
          useTripStore.getState().reset();
          useTripStore.getState().sync().catch(() => {});
        }

        if (pwdData?.user && pwdData?.session) {
          const profile = await loadProfile(pwdData.user.id);
          const isProfileComplete = !!profile?.complete;

          const resolvedName =
            (profile?.name !== 'Friend' ? profile?.name : undefined) ||
            pwdData.user.user_metadata?.name ||
            cleanEmail.split('@')[0];

          useAuthStore.getState().setUser({
            id: pwdData.user.id,
            email: pwdData.user.email || cleanEmail,
            phone: profile?.phone || '',
            name: resolvedName,
            avatar: profile?.avatar || pwdData.user.user_metadata?.avatar_url,
            paymentMethods: profile?.paymentMethods || [],
          });
          useAuthStore.getState().setSession(pwdData.session);
          useAuthStore.getState().updateProfile({
            name: resolvedName,
            email: pwdData.user.email || cleanEmail,
            phone: profile?.phone || '',
            avatar: profile?.avatar || pwdData.user.user_metadata?.avatar_url,
            paymentMethods: profile?.paymentMethods || [],
          });

          if (isProfileComplete) {
            useAuthStore.getState().setOnboardingDone(true);
            useAuthStore.getState().setShowWelcomeModal(false);
            router.replace('/');
          } else {
            useAuthStore.getState().setShowWelcomeModal(false);
            router.replace('/(auth)/profile-setup');
          }
          return;
        }
      } else {
        // Sign Up with email OTP verification
        const userName = name.trim();
        const cleanUpi = upiId.trim();

        // Guest on this phone → attach email to the SAME account (groups kept)
        if (await isAnonymousSession()) {
          await startEmailUpgrade(cleanEmail, password, userName);
          if (userName) useAuthStore.getState().updateProfile({ name: userName });
          router.push({
            pathname: '/(auth)/verify',
            params: { email: cleanEmail, type: 'email_change', name: userName, upiId: cleanUpi },
          });
          return;
        }
        const { error: signUpError } = await supabase.auth.signUp({
          email: cleanEmail,
          password,
          options: {
            data: {
              name: userName,
              upi_id: cleanUpi || undefined,
            },
            emailRedirectTo: undefined,
          },
        });

        if (signUpError) throw signUpError;

        await supabase.auth.signOut();

        const { error: otpError } = await supabase.auth.signInWithOtp({
          email: cleanEmail,
          options: { shouldCreateUser: false },
        });

        if (otpError) {
          console.warn('OTP dispatch notice:', otpError.message);
        }

        router.push({
          pathname: '/(auth)/verify',
          params: {
            email: cleanEmail,
            type: 'signup',
            name: userName,
            upiId: cleanUpi,
          },
        });
      }
    } catch (err: any) {
      console.warn('Auth error:', err);
      const msg = err.message || 'Authentication failed. Please check your credentials.';
      Alert.alert(mode === 'login' ? 'Sign In Failed' : 'Sign Up Failed', msg);
    } finally {
      setLoading(false);
    }
  };

  const handleForgotPassword = async () => {
    const targetEmail = (resetEmail || email).trim().toLowerCase();
    if (!targetEmail || !targetEmail.includes('@')) {
      Alert.alert('Email Required', 'Please enter your registered email address.');
      return;
    }

    try {
      setResetLoading(true);
      const { error } = await supabase.auth.resetPasswordForEmail(targetEmail);
      if (error) throw error;

      setForgotModalVisible(false);
      Alert.alert(
        'Password Reset Sent',
        `A password reset link was dispatched to ${targetEmail}. Please check your inbox.`,
      );
    } catch (err: any) {
      Alert.alert('Reset Failed', err.message || 'Could not send reset email. Please try again.');
    } finally {
      setResetLoading(false);
    }
  };

  const handleSkip = () => {
    router.replace('/');
  };

  const tabBorder = 1;
  const tabPadding = 3;
  const tabWidth =
    tabContainerWidth > 0
      ? (tabContainerWidth - tabPadding * 2 - tabBorder * 2) / 2
      : 0;
  const availableRails = getPaymentRailsForCountry(selectedCountry.code);
  const currentRail = availableRails.find((r) => r.rail === selectedRail) || availableRails[0];

  return (
    <KeyboardAvoidingView
      style={[styles.screen, { backgroundColor: c.bg }]}
      behavior="padding"
    >
      <ScrollView
        contentContainerStyle={[
          styles.scrollContent,
          {
            paddingTop: insets.top + space.md,
            paddingBottom: insets.bottom + space.xxl,
          },
        ]}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
      >
        {/* Top Header with Prominent Brand Logo */}
        <View style={styles.topRow}>
          <Pressable onPress={handleSkip} hitSlop={14} style={styles.closeBtn}>
            <Ionicons name="close" size={24} color={c.textSecondary} />
          </Pressable>
          <FairpayLogo width={180} />
          <View style={{ width: 36 }} />
        </View>

        {/* Title */}
        <View style={styles.header}>
          <Text style={[styles.title, { color: c.text }]}>
            {mode === 'signup' ? 'Create account' : 'Welcome back'}
          </Text>
          <Text style={[styles.subtitle, { color: c.textSecondary }]}>
            Zero-friction shared money for any group
          </Text>
        </View>

        {/* Switcher Tabs: Sign Up first, then Log In */}
        <View
          style={[
            styles.tabsWrap,
            {
              backgroundColor: darkMode ? '#2C2C2E' : '#F2F2F7',
              borderColor: darkMode ? '#3A3A3C' : '#E5E5EA',
              borderWidth: 1,
            },
          ]}
          onLayout={(e) => setTabContainerWidth(e.nativeEvent.layout.width)}
        >
          {tabWidth > 0 && (
            <Animated.View
              style={[
                styles.tabIndicator,
                {
                  width: tabWidth,
                  backgroundColor: darkMode ? '#444448' : '#FFFFFF',
                  borderColor: darkMode ? 'rgba(255, 255, 255, 0.12)' : 'rgba(0, 0, 0, 0.04)',
                  borderWidth: 1,
                  shadowOpacity: darkMode ? 0.35 : 0.08,
                  transform: [
                    {
                      translateX: indicatorAnim.interpolate({
                        inputRange: [0, 1],
                        outputRange: [0, tabWidth],
                      }),
                    },
                  ],
                },
              ]}
            />
          )}

          <Pressable
            style={styles.tab}
            onPress={() => switchMode('signup')}
            hitSlop={4}
          >
            <Ionicons
              name="person-add-outline"
              size={15}
              color={mode === 'signup' ? c.text : c.textSecondary}
            />
            <Text
              style={[
                styles.tabText,
                {
                  color: mode === 'signup' ? c.text : c.textSecondary,
                  fontWeight: mode === 'signup' ? '500' : '400',
                },
              ]}
            >
              Sign Up
            </Text>
          </Pressable>

          <Pressable
            style={styles.tab}
            onPress={() => switchMode('login')}
            hitSlop={4}
          >
            <Ionicons
              name="log-in-outline"
              size={15}
              color={mode === 'login' ? c.text : c.textSecondary}
            />
            <Text
              style={[
                styles.tabText,
                {
                  color: mode === 'login' ? c.text : c.textSecondary,
                  fontWeight: mode === 'login' ? '500' : '400',
                },
              ]}
            >
              Log In
            </Text>
          </Pressable>
        </View>

        {/* Form Body */}
        <View style={styles.form}>
          {mode === 'signup' && (
            <View style={styles.inputWrap}>
              <Text style={[styles.label, { color: c.textSecondary }]}>Full Name</Text>
              <TextInput
                value={name}
                onChangeText={setName}
                placeholder="e.g. Vikas Sharma"
                placeholderTextColor={c.textTertiary}
                autoCapitalize="words"
                style={[
                  styles.input,
                  {
                    backgroundColor: darkMode ? '#1C1C1E' : '#FFFFFF',
                    borderColor: c.separator,
                    color: c.text,
                  },
                ]}
              />
            </View>
          )}

          <View style={styles.inputWrap}>
            <Text style={[styles.label, { color: c.textSecondary }]}>Email Address</Text>
            <TextInput
              value={email}
              onChangeText={setEmail}
              placeholder="name@example.com"
              placeholderTextColor={c.textTertiary}
              autoCapitalize="none"
              keyboardType="email-address"
              autoComplete="email"
              style={[
                styles.input,
                {
                  backgroundColor: darkMode ? '#1C1C1E' : '#FFFFFF',
                  borderColor: c.separator,
                  color: c.text,
                },
              ]}
            />
          </View>

          <View style={styles.inputWrap}>
            <View style={styles.passwordHeaderRow}>
              <Text style={[styles.label, { color: c.textSecondary }]}>Password</Text>
              {mode === 'login' && (
                <Pressable
                  onPress={() => {
                    setResetEmail(email);
                    setForgotModalVisible(true);
                  }}
                  hitSlop={8}
                >
                  <Text style={[styles.forgotLink, { color: c.textSecondary }]}>Forgot password?</Text>
                </Pressable>
              )}
            </View>
            <View
              style={[
                styles.passwordRow,
                {
                  backgroundColor: darkMode ? '#1C1C1E' : '#FFFFFF',
                  borderColor: c.separator,
                },
              ]}
            >
              <TextInput
                value={password}
                onChangeText={setPassword}
                placeholder="At least 6 characters"
                placeholderTextColor={c.textTertiary}
                secureTextEntry={!showPassword}
                style={[styles.passwordInput, { color: c.text }]}
              />
              <Pressable
                onPress={() => setShowPassword((prev) => !prev)}
                hitSlop={8}
                style={styles.eyeBtn}
              >
                <Ionicons
                  name={showPassword ? 'eye-off-outline' : 'eye-outline'}
                  size={19}
                  color={c.textSecondary}
                />
              </Pressable>
            </View>
          </View>

          {mode === 'signup' && (
            <View style={{ marginTop: space.xs, marginBottom: space.xs }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 6 }}>
                <Text style={[styles.label, { color: c.textSecondary, marginBottom: 0 }]}>
                  How you get paid
                </Text>
                {/* Country selector button */}
                <Pressable
                  onPress={() => setCountryPickerVisible(true)}
                  style={[styles.countryBtn, { borderColor: c.separator, backgroundColor: darkMode ? '#1C1C1E' : '#F5F5F7' }]}
                  hitSlop={8}
                >
                  <Text style={styles.countryFlag}>{selectedCountry.flag}</Text>
                  <Text style={[styles.countryDial, { color: c.text }]}>{selectedCountry.dialCode}</Text>
                  <Ionicons name="chevron-down" size={12} color={c.textSecondary} />
                </Pressable>
              </View>

              <Text style={{ fontSize: 11.5, color: c.textTertiary, fontWeight: '300', marginBottom: 8, marginLeft: 2 }}>
                Pick your preferred app & handle for 1-tap WhatsApp settlement.
              </Text>

              {/* Brand cards carousel with SVG logos */}
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={{ gap: 8, paddingVertical: 4 }}
              >
                {availableRails.map((r) => {
                  const on = selectedRail === r.rail;
                  return (
                    <Pressable
                      key={r.rail}
                      onPress={() => setSelectedRail(r.rail)}
                      style={[
                        styles.paymentRailCard,
                        {
                          backgroundColor: on ? (darkMode ? '#1E293B' : '#F0FDF4') : (darkMode ? '#1C1C1E' : '#FFFFFF'),
                          borderColor: on ? c.accent : c.separator,
                        },
                      ]}
                    >
                      <PaymentBrandLogo brand={r.brand} size={22} />
                      <Text
                        style={[
                          styles.paymentRailLabel,
                          { color: on ? c.text : c.textSecondary, fontWeight: on ? '500' : '400' },
                        ]}
                      >
                        {r.label}
                      </Text>
                    </Pressable>
                  );
                })}
              </ScrollView>

              {/* Dynamic Handle / UPI input */}
              <View style={[styles.inputWrap, { marginTop: space.sm }]}>
                <TextInput
                  value={upiId}
                  onChangeText={setUpiId}
                  placeholder={currentRail.placeholder}
                  placeholderTextColor={c.textTertiary}
                  autoCapitalize="none"
                  autoCorrect={false}
                  style={[
                    styles.input,
                    {
                      backgroundColor: darkMode ? '#1C1C1E' : '#FFFFFF',
                      borderColor: c.separator,
                      color: c.text,
                    },
                  ]}
                />
              </View>
            </View>
          )}

          <View style={{ marginTop: space.sm }}>
            <PrimaryButton
              label={loading ? 'Processing…' : mode === 'signup' ? 'Create Account' : 'Sign In'}
              variant="accent"
              disabled={loading}
              labelStyle={styles.btnLabel}
              onPress={handleAuth}
            />
          </View>

          {/* Bottom Switcher Link */}
          <Pressable
            onPress={() => switchMode(mode === 'signup' ? 'login' : 'signup')}
            style={styles.modeToggle}
          >
            <Text style={[styles.modeToggleText, { color: c.textSecondary }]}>
              {mode === 'signup' ? (
                <>Already have an account? <Text style={{ color: c.text, fontWeight: '500' }}>Log in</Text></>
              ) : (
                <>Don't have an account? <Text style={{ color: c.text, fontWeight: '500' }}>Sign up</Text></>
              )}
            </Text>
          </Pressable>
        </View>

        {/* Skip Button */}
        <Pressable onPress={handleSkip} style={styles.skipBtn}>
          <Text style={[styles.skipText, { color: c.textSecondary }]}>
            Skip for now · Explore as guest
          </Text>
        </Pressable>

        {/* Footer Terms */}
        <View style={styles.footer}>
          <Text style={[styles.terms, { color: c.textTertiary }]}>
            By continuing, you agree to our{' '}
            <Text
              onPress={() => router.push('/privacy')}
              style={{ color: c.text, textDecorationLine: 'underline', fontWeight: '500' }}
            >
              Terms & Privacy Policy
            </Text>
          </Text>
        </View>
      </ScrollView>

      {/* Forgot Password Modal */}
      <Modal
        visible={forgotModalVisible}
        transparent
        animationType="slide"
        onRequestClose={() => setForgotModalVisible(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={[styles.modalSheet, { backgroundColor: c.card }]}>
            <View style={styles.modalHeader}>
              <Text style={[styles.modalTitle, { color: c.text }]}>Reset Password</Text>
              <Pressable onPress={() => setForgotModalVisible(false)} hitSlop={10}>
                <Ionicons name="close" size={24} color={c.textSecondary} />
              </Pressable>
            </View>

            <Text style={[styles.modalSubtitle, { color: c.textSecondary }]}>
              Enter your registered email address and we will dispatch a secure password reset link.
            </Text>

            <TextInput
              value={resetEmail}
              onChangeText={setResetEmail}
              placeholder="name@example.com"
              placeholderTextColor={c.textTertiary}
              autoCapitalize="none"
              keyboardType="email-address"
              style={[
                styles.modalInput,
                {
                  backgroundColor: darkMode ? '#1C1C1E' : '#FFFFFF',
                  borderColor: c.separator,
                  color: c.text,
                },
              ]}
            />

            <View style={{ marginTop: space.lg }}>
              <PrimaryButton
                label={resetLoading ? 'Sending…' : 'Send Reset Link'}
                variant="accent"
                disabled={resetLoading}
                labelStyle={styles.btnLabel}
                onPress={handleForgotPassword}
              />
            </View>
          </View>
        </View>
      </Modal>

      {/* Country Picker Modal */}
      <Modal
        visible={countryPickerVisible}
        transparent
        animationType="slide"
        onRequestClose={() => setCountryPickerVisible(false)}
      >
        <Pressable
          style={styles.modalOverlay}
          onPress={() => setCountryPickerVisible(false)}
        >
          <Pressable style={[styles.modalSheet, { backgroundColor: c.card }]} onPress={(e) => e.stopPropagation()}>
            <View style={styles.modalHeader}>
              <Text style={[styles.modalTitle, { color: c.text }]}>Select Country</Text>
              <Pressable onPress={() => setCountryPickerVisible(false)} hitSlop={10}>
                <Ionicons name="close" size={24} color={c.textSecondary} />
              </Pressable>
            </View>
            <ScrollView showsVerticalScrollIndicator={false} style={{ maxHeight: 380 }}>
              {COUNTRY_CODES.map((item) => {
                const isSelected = selectedCountry.code === item.code;
                return (
                  <Pressable
                    key={item.code}
                    onPress={() => {
                      setSelectedCountry(item);
                      const countryRails = getPaymentRailsForCountry(item.code);
                      if (countryRails.length > 0) {
                        setSelectedRail(countryRails[0].rail);
                      }
                      setCountryPickerVisible(false);
                    }}
                    style={[
                      styles.countryItem,
                      {
                        borderBottomColor: c.separator,
                        backgroundColor: isSelected ? (darkMode ? '#1E293B' : '#F0FDF4') : 'transparent',
                      },
                    ]}
                  >
                    <Text style={styles.countryItemFlag}>{item.flag}</Text>
                    <Text style={[styles.countryItemName, { color: c.text }]}>{item.name}</Text>
                    <Text style={[styles.countryItemDial, { color: c.textSecondary }]}>{item.dialCode}</Text>
                    {isSelected && (
                      <Ionicons name="checkmark" size={18} color={c.accent} style={{ marginLeft: 8 }} />
                    )}
                  </Pressable>
                );
              })}
            </ScrollView>
          </Pressable>
        </Pressable>
      </Modal>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
  },
  scrollContent: {
    paddingHorizontal: space.xl,
    flexGrow: 1,
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: space.xxl,
  },
  closeBtn: {
    width: 36,
    height: 36,
    alignItems: 'center',
    justifyContent: 'center',
  },
  header: {
    alignItems: 'center',
    marginBottom: space.xl,
  },
  title: {
    fontSize: 27,
    fontWeight: '300', // Apple SF Pro Display Light
    letterSpacing: -0.6,
    textAlign: 'center',
    marginBottom: 6,
  },
  subtitle: {
    fontSize: 13.5,
    fontWeight: '300',
    textAlign: 'center',
    lineHeight: 19,
    letterSpacing: -0.1,
  },
  tabsWrap: {
    position: 'relative',
    flexDirection: 'row',
    borderRadius: radius.md,
    padding: 3,
    marginBottom: space.xl,
  },
  tabIndicator: {
    position: 'absolute',
    top: 3,
    bottom: 3,
    left: 3,
    borderRadius: radius.sm,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1.5 },
    shadowOpacity: 0.08,
    shadowRadius: 3,
    elevation: 2,
  },
  tab: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 10,
    borderRadius: radius.sm,
    zIndex: 1,
  },
  tabText: {
    fontSize: 13.5,
    letterSpacing: -0.1,
  },
  form: {
    gap: space.md,
  },
  inputWrap: {
    gap: 6,
  },
  label: {
    fontSize: 12.5,
    fontWeight: '400',
    marginLeft: 2,
    letterSpacing: -0.1,
  },
  passwordHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginLeft: 2,
  },
  forgotLink: {
    fontSize: 12,
    fontWeight: '400',
    letterSpacing: -0.1,
    textDecorationLine: 'underline',
  },
  input: {
    height: 50,
    borderRadius: radius.md,
    borderWidth: 1.5,
    paddingHorizontal: space.md,
    fontSize: 15,
    fontWeight: '400',
    letterSpacing: -0.1,
  },
  passwordRow: {
    flexDirection: 'row',
    alignItems: 'center',
    height: 50,
    borderRadius: radius.md,
    borderWidth: 1.5,
    paddingHorizontal: space.md,
  },
  passwordInput: {
    flex: 1,
    height: '100%',
    fontSize: 15,
    fontWeight: '400',
    letterSpacing: -0.1,
  },
  eyeBtn: {
    padding: 6,
  },
  btnLabel: {
    fontSize: 15,
    fontWeight: '500',
    letterSpacing: -0.2,
  },
  modeToggle: {
    alignItems: 'center',
    paddingVertical: space.md,
  },
  modeToggleText: {
    fontSize: 13,
    fontWeight: '400',
    letterSpacing: -0.1,
  },
  skipBtn: {
    alignItems: 'center',
    paddingVertical: space.md,
    marginTop: space.xs,
  },
  skipText: {
    fontSize: 13,
    fontWeight: '400',
    letterSpacing: -0.1,
  },
  footer: {
    marginTop: 'auto',
    paddingTop: space.xl,
    alignItems: 'center',
  },
  terms: {
    fontSize: 11.5,
    fontWeight: '400',
    textAlign: 'center',
    lineHeight: 18,
    letterSpacing: -0.1,
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.6)',
    justifyContent: 'flex-end',
  },
  modalSheet: {
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    padding: space.xl,
    paddingBottom: 40,
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 8,
  },
  modalTitle: {
    fontSize: 20,
    fontWeight: '300',
    letterSpacing: -0.4,
  },
  modalSubtitle: {
    fontSize: 13,
    fontWeight: '300',
    lineHeight: 18,
    marginBottom: 16,
    letterSpacing: -0.1,
  },
  modalInput: {
    height: 50,
    borderRadius: radius.md,
    borderWidth: 1.5,
    paddingHorizontal: space.md,
    fontSize: 15,
    fontWeight: '400',
    letterSpacing: -0.1,
  },
  countryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 8,
    borderWidth: 1,
  },
  countryFlag: { fontSize: 14 },
  countryDial: {
    fontSize: 12.5,
    fontWeight: '500',
    letterSpacing: -0.1,
  },
  paymentRailCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 12,
    borderWidth: 1.5,
  },
  paymentRailLabel: {
    fontSize: 12.5,
    letterSpacing: -0.1,
  },
  countryItem: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 12,
    paddingHorizontal: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderRadius: 10,
  },
  countryItemFlag: { fontSize: 20, marginRight: 10 },
  countryItemName: {
    flex: 1,
    fontSize: 14,
    fontWeight: '400',
    letterSpacing: -0.1,
  },
  countryItemDial: {
    fontSize: 13,
    fontWeight: '400',
    letterSpacing: -0.1,
  },
});

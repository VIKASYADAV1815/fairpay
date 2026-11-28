import React, { useState } from 'react';
import {
  View,
  Text,
  Image,
  StyleSheet,
  type StyleProp,
  type ViewStyle,
  type TextStyle,
} from 'react-native';
import { useAuthStore } from '@/store/auth';
import { useColors } from '@/store/theme';
import { type } from '@/theme/tokens';

type Props = {
  name: string;
  avatarUri?: string | null;
  size?: number;
  style?: StyleProp<ViewStyle>;
  textStyle?: StyleProp<TextStyle>;
  /** Optional custom background color for fallback initial circle */
  bgColor?: string;
  textColor?: string;
};

/**
 * Universal Member & User Avatar
 *
 * Automatically displays the user's uploaded profile picture instead of "Y" or initials:
 * - If avatarUri is provided, renders the image.
 * - If name is 'You' or matches the current user, falls back to the user's uploaded profile photo.
 * - Falls back to a clean initial letter if no photo is available or if loading fails.
 */
export function MemberAvatar({
  name,
  avatarUri,
  size = 38,
  style,
  textStyle,
  bgColor,
  textColor,
}: Props) {
  const c = useColors();
  const [imgError, setImgError] = useState(false);
  const authAvatar = useAuthStore((s) => s.avatar || s.user?.avatar);
  const authName = useAuthStore((s) => s.name || s.user?.name);
  const authId = useAuthStore((s) => s.user?.id);

  // Check if this member is the logged-in user
  const trimmed = (name || '').trim().toLowerCase();
  const isYou =
    trimmed === 'you' ||
    Boolean(authName && trimmed === authName.trim().toLowerCase()) ||
    Boolean(authId && name === authId);

  // Resolve photo URI: member's avatar or current user's profile photo
  const resolvedUri = avatarUri || (isYou ? authAvatar : undefined);

  if (resolvedUri && !imgError) {
    return (
      <View
        style={[
          styles.wrap,
          {
            width: size,
            height: size,
            borderRadius: size / 2,
            backgroundColor: c.fillSecondary,
          },
          style,
        ]}
      >
        <Image
          source={{ uri: resolvedUri }}
          style={{ width: size, height: size, borderRadius: size / 2 }}
          onError={() => setImgError(true)}
          resizeMode="cover"
        />
      </View>
    );
  }

  const initial = (name || '?').trim().slice(0, 1).toUpperCase();
  const bg = bgColor || (isYou ? c.accent : c.accentSoft || c.fill);
  const textCol = textColor || (isYou ? c.accentInk : c.text);

  return (
    <View
      style={[
        styles.wrap,
        {
          width: size,
          height: size,
          borderRadius: size / 2,
          backgroundColor: bg,
        },
        style,
      ]}
    >
      <Text
        style={[
          styles.text,
          {
            fontSize: size * 0.42,
            color: textCol,
          },
          textStyle,
        ]}
      >
        {initial}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  text: {
    ...type.subheadline,
    fontWeight: '600',
  },
});

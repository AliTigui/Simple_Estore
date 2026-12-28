import { Pressable, Text, View } from 'react-native-web'
import type { ReactNode } from 'react'
import { brand } from '../../shared/brand'

/** Shared React Native primitives: this component also works with react-native on iOS/Android. */
export function NativeButton({ children, onPress, disabled = false, secondary = false, icon }: {
  children: string; onPress: () => void; disabled?: boolean; secondary?: boolean; icon?: ReactNode
}) {
  return <Pressable
    role="button"
    aria-disabled={disabled}
    disabled={disabled}
    onPress={onPress}
    style={({ pressed, hovered }: { pressed: boolean; hovered?: boolean }) => [
      styles.button,
      secondary && styles.secondary,
      hovered && { opacity: 0.86 },
      pressed && { transform: [{ scale: 0.985 }] },
      disabled && { opacity: 0.45 },
    ]}
  >
    <Text style={[styles.label, secondary && { color: brand.colors.primary }]}>{children}</Text>
    {icon ? <View>{icon}</View> : null}
  </Pressable>
}
const styles = {
  button: { backgroundColor: brand.colors.primary, minHeight: 50, paddingHorizontal: 23, paddingVertical: 15, borderRadius: 4, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 18, cursor: 'pointer', transitionDuration: '180ms' },
  secondary: { backgroundColor: brand.colors.surface, borderWidth: 1, borderColor: brand.colors.border },
  label: { color: '#fff', fontFamily: 'inherit', fontSize: 13, fontWeight: '600', textAlign: 'center' },
} as const

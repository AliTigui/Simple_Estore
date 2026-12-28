import 'react-native-web'
import type { AriaRole } from 'react'

// RN Web 0.21 supports role on View/Pressable; the community types omit it.
declare module 'react-native-web' {
  interface ViewProps {
    role?: AriaRole
  }
}

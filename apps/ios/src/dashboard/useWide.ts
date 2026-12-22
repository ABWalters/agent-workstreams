import { useWindowDimensions } from "react-native"
import { WIDE } from "../ui/theme.ts"

export const useWide = () => useWindowDimensions().width >= WIDE

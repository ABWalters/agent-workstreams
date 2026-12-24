import { useWindowDimensions } from "react-native"
import { isWideLayout } from "../logic/layout.ts"

export const useWide = () => {
  const { width, height } = useWindowDimensions()
  return isWideLayout(width, height)
}

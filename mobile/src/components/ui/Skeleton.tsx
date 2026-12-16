import { useEffect, useState } from "react"
import { Animated, type DimensionValue, View } from "react-native"
import { makeStyles } from "@/lib/theme"
import Card from "./Card"

type Props = { width?: DimensionValue, height: number, radius?: number }

/** A pulsing placeholder, like Tailwind's animate-pulse */
export const Skeleton = ({ width = "100%", height, radius = 6 }: Props) => {
  const styles = useStyles()
  const [opacity] = useState(() => new Animated.Value(1))
  useEffect(() => {
    const pulse = Animated.loop(Animated.sequence([
      Animated.timing(opacity, { toValue: 0.5, duration: 1000, useNativeDriver: true }),
      Animated.timing(opacity, { toValue: 1, duration: 1000, useNativeDriver: true }),
    ]))
    pulse.start()
    return () => pulse.stop()
  }, [opacity])
  return <Animated.View style={[styles.block, { width, height, borderRadius: radius, opacity }]} />
}

export const SkeletonList = ({ count = 4 }: { count?: number }) => {
  const styles = useStyles()
  return (
    <View style={styles.list} accessibilityLabel="Loading">
      {Array.from({ length: count }, (_, i) => (
        <Card key={i} style={styles.card}>
          <Skeleton width="66%" height={16} />
          <View style={styles.gap} />
          <Skeleton width="33%" height={12} />
        </Card>
      ))}
    </View>
  )
}

const useStyles = makeStyles(({ colors }) => ({
  block: { backgroundColor: colors.raised },
  list: { gap: 12 },
  card: { padding: 16 },
  gap: { height: 12 },
}))

import { useQuery } from "@apollo/client/react"
import { Stack } from "expo-router"
import { FlatList, Pressable, StyleSheet, Text, View } from "react-native"
import { HouseholdsDocument } from "@/__generated__/types"
import { useAuth } from "@/auth/authContext"
import { colors } from "@/lib/theme"

// Placeholder home: proves auth and the API work end to end. Screens get ported from client/ next.
export default function HomeScreen() {
  const { currentUser, logout } = useAuth()
  const { data, loading, refetch } = useQuery(HouseholdsDocument)

  return (
    <View style={styles.screen}>
      <Stack.Screen
        options={{
          title: "Households",
          headerRight: () => (
            <Pressable onPress={logout} hitSlop={8}>
              <Text style={styles.link}>Log out</Text>
            </Pressable>
          ),
        }}
      />
      <Text style={styles.greeting}>Signed in as {currentUser?.name ?? currentUser?.email ?? "…"}</Text>
      <FlatList
        data={data?.households ?? []}
        keyExtractor={(h) => h.id}
        refreshing={loading}
        onRefresh={() => refetch()}
        renderItem={({ item }) => (
          <View style={styles.card}>
            <Text style={styles.cardTitle}>{item.name}</Text>
            <Text style={styles.muted}>{item.users?.length ?? 0} members</Text>
          </View>
        )}
        ListEmptyComponent={loading ? undefined : <Text style={styles.muted}>No households yet</Text>}
      />
    </View>
  )
}

const styles = StyleSheet.create({
  screen: { flex: 1, padding: 16 },
  greeting: { color: colors.muted, marginBottom: 12 },
  card: { backgroundColor: "#fff", borderRadius: 8, padding: 16, marginBottom: 8, borderWidth: 1, borderColor: colors.border },
  cardTitle: { fontSize: 17, fontWeight: "600", color: colors.text },
  muted: { color: colors.muted },
  link: { color: colors.text, fontWeight: "600" },
})

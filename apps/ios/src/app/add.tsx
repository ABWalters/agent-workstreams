// Adding a server while the others stay.
import { router } from "expo-router"
import { AddServer } from "../ui/signin/AddServer.tsx"

export default function Add() {
  return <AddServer onDone={() => router.back()} />
}

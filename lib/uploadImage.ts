import * as FileSystem from "expo-file-system/legacy";
import { supabase } from "./supabase";

export async function uploadImage(
  userId: string,
  imageUri: string,
): Promise<string> {
  const base64 = await FileSystem.readAsStringAsync(imageUri, {
    encoding: "base64",
  });

  const binaryStr = atob(base64);
  const bytes = new Uint8Array(binaryStr.length);

  for (let i = 0; i < binaryStr.length; i++) {
    bytes[i] = binaryStr.charCodeAt(i);
  }

  const filePath = `${userId}/${Date.now()}.jpg`;

  const { data, error } = await supabase.storage
    .from("avatars")
    .upload(filePath, bytes, {
      contentType: "image/jpeg",
      upsert: false,
    });

  if (error) {
    throw error;
  }

  return data.path;
}

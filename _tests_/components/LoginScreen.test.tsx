// import React from "react";
// import { render, fireEvent, waitFor } from "@testing-library/react-native";
// import { router } from "expo-router";
// import LoginScreen from "@/app/(auth)/signin";

// // 1. Mock Expo Router
// jest.mock("expo-router", () => ({
//   router: {
//     replace: jest.fn(),
//     push: jest.fn(),
//   },
// }));

// // 2. Mock Supabase
// jest.mock("../../../lib/supabase", () => ({
//   supabase: {
//     auth: {
//       signInWithPassword: jest.fn(),
//     },
//   },
// }));

// // 3. Mock Expo Vector Icons to avoid font-loading warnings in Jest
// jest.mock("@expo/vector-icons", () => ({
//   Ionicons: "Ionicons",
// }));

// // 4. Mock AuthHeader if it has complex dependencies (optional)
// jest.mock("../components/AuthHeader", () => "AuthHeader");

// describe("LoginScreen", () => {
//   beforeEach(() => {
//     jest.clearAllMocks();
//   });

//   it("shows validation errors when submitting empty fields", () => {
//     const { getByTestId, getByText } = render(<LoginScreen />);

//     fireEvent.press(getByTestId("login-submit"));

//     expect(getByText("Email is required.")).toBeTruthy();
//     expect(getByText("Password is required.")).toBeTruthy();
//     expect(supabase.auth.signInWithPassword).not.toHaveBeenCalled();
//   });

//   it("shows validation errors for invalid email and short password", () => {
//     const { getByTestId, getByText } = render(<LoginScreen />);

//     fireEvent.changeText(getByTestId("login-email"), "not-an-email");
//     fireEvent.changeText(getByTestId("login-password"), "12345");
//     fireEvent.press(getByTestId("login-submit"));

//     expect(getByText("Enter a valid email.")).toBeTruthy();
//     expect(getByText("Password must be at least 6 characters.")).toBeTruthy();
//     expect(supabase.auth.signInWithPassword).not.toHaveBeenCalled();
//   });

//   it("signs in successfully and redirects to /(tabs)", async () => {
//     (supabase.auth.signInWithPassword as jest.Mock).mockResolvedValueOnce({
//       data: { session: { access_token: "fake-token" } },
//       error: null,
//     });

//     const { getByTestId } = render(<LoginScreen />);

//     fireEvent.changeText(getByTestId("login-email"), "  user@example.com  ");
//     fireEvent.changeText(getByTestId("login-password"), "secret123");
//     fireEvent.press(getByTestId("login-submit"));

//     await waitFor(() => {
//       // Verifies email is trimmed before calling Supabase
//       expect(supabase.auth.signInWithPassword).toHaveBeenCalledWith({
//         email: "user@example.com",
//         password: "secret123",
//       });
//       expect(router.replace).toHaveBeenCalledWith("/(tabs)");
//     });
//   });

//   it("displays server error message when Supabase returns an auth error", async () => {
//     (supabase.auth.signInWithPassword as jest.Mock).mockResolvedValueOnce({
//       data: { session: null },
//       error: { message: "Invalid login credentials" },
//     });

//     const { getByTestId, findByText } = render(<LoginScreen />);

//     fireEvent.changeText(getByTestId("login-email"), "user@example.com");
//     fireEvent.changeText(getByTestId("login-password"), "wrongpass");
//     fireEvent.press(getByTestId("login-submit"));

//     expect(await findByText("Invalid login credentials")).toBeTruthy();
//     expect(router.replace).not.toHaveBeenCalled();
//   });

//   it("navigates to signup screen when Sign up button is pressed", () => {
//     const { getByTestId } = render(<LoginScreen />);

//     fireEvent.press(getByTestId("signup-btn"));

//     expect(router.push).toHaveBeenCalledWith("/(auth)/signup");
//   });
// });

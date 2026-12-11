<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\User;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\RateLimiter;
use Illuminate\Validation\ValidationException;

class AuthController extends Controller
{
    private const MAX_LOGIN_ATTEMPTS = 5;

    private const LOGIN_DECAY_SECONDS = 60;

    /**
     * POST /api/login (Publik)
     * Validasi email & password, lalu buat sesi Sanctum untuk SPA.
     */
    public function login(Request $request)
    {
        $email = strtolower(trim((string) $request->input('email', '')));
        $rateLimitKeys = [
            'login:ip:'.($request->ip() ?? 'unknown'),
            'login:email:'.hash('sha256', $email),
        ];

        foreach ($rateLimitKeys as $key) {
            if (RateLimiter::tooManyAttempts($key, self::MAX_LOGIN_ATTEMPTS)) {
                $retryAfter = max(1, RateLimiter::availableIn($key));

                return response()->json([
                    'success' => false,
                    'message' => "Terlalu banyak percobaan login. Coba lagi dalam {$retryAfter} detik.",
                    'errors' => [],
                ], 429)->header('Retry-After', (string) $retryAfter);
            }
        }

        try {
            $credentials = $request->validate([
                'email' => 'required|email',
                'password' => 'required|string',
                'role' => 'required|in:admin,staf',
            ]);
        } catch (ValidationException $e) {
            return response()->json([
                'success' => false,
                'message' => 'Data yang dikirim tidak valid.',
                'errors' => $e->errors(),
            ], 422);
        }

        $user = User::where('email', $email)->first();

        if (
            !$user
            || !Hash::check($credentials['password'], $user->password)
            || $user->role !== $credentials['role']
        ) {
            foreach ($rateLimitKeys as $key) {
                RateLimiter::hit($key, self::LOGIN_DECAY_SECONDS);
            }

            return response()->json([
                'success' => false,
                'message' => 'Email atau kata sandi tidak sesuai.',
                'errors' => [],
            ], 401);
        }

        Auth::guard('web')->login($user);
        $request->session()->regenerate();
        $user->createToken('arenaps_token')->plainTextToken;

        foreach ($rateLimitKeys as $key) {
            RateLimiter::clear($key);
        }

        return response()->json([
            'success' => true,
            'message' => 'Login berhasil.',
            'data' => [
                'user' => $user,
            ],
        ], 200);
    }

    /**
     * GET /api/me (auth:sanctum)
     * Mengembalikan data user yang sedang login.
     */
    public function me(Request $request)
    {
        return response()->json([
            'success' => true,
            'message' => 'Data user yang sedang login.',
            'data' => $request->user(),
        ], 200);
    }

    /**
     * POST /api/logout (auth:sanctum)
     * Hapus token aktif milik user.
     */
    public function logout(Request $request)
    {
        $user = $request->user();

        if ($user->role === 'staf') {
            Cache::forever('staff:last_logout:'.$user->getAuthIdentifier(), now()->timestamp);
        }

        $user->tokens()->delete();

        if ($request->hasSession()) {
            Auth::guard('web')->logout();
            $request->session()->invalidate();
            $request->session()->regenerateToken();
        }

        return response()->json([
            'success' => true,
            'message' => 'Logout berhasil.',
            'data' => [],
        ], 200);
    }
}

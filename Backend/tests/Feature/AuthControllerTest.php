<?php

namespace Tests\Feature;

use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\RateLimiter;
use Tests\TestCase;

class AuthControllerTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();

        $this->withHeader('Origin', 'http://localhost:5173');
        RateLimiter::clear('login:ip:127.0.0.1');

        foreach (['admin@arenaps.com', 'staff@arenaps.com', 'unknown@arenaps.com'] as $email) {
            RateLimiter::clear('login:email:'.hash('sha256', $email));
        }
    }

    public function test_login_requires_the_selected_role_to_match_the_account(): void
    {
        $user = $this->createUser('staff@arenaps.com', 'staf');

        $response = $this->postJson('/api/login', [
            'email' => $user->email,
            'password' => 'CorrectPassword123',
            'role' => 'admin',
        ]);

        $response->assertUnauthorized()
            ->assertJson([
                'success' => false,
                'message' => 'Email atau kata sandi tidak sesuai.',
            ]);

        $this->assertDatabaseCount('personal_access_tokens', 0);
    }

    public function test_invalid_credentials_use_a_generic_message_and_matching_role_logs_in(): void
    {
        $user = $this->createUser('admin@arenaps.com', 'admin');

        $wrongPassword = $this->postJson('/api/login', [
            'email' => $user->email,
            'password' => 'WrongPassword123',
            'role' => 'admin',
        ]);
        $unknownEmail = $this->postJson('/api/login', [
            'email' => 'unknown@arenaps.com',
            'password' => 'WrongPassword123',
            'role' => 'admin',
        ]);

        $wrongPassword->assertUnauthorized();
        $unknownEmail->assertUnauthorized();
        $this->assertSame(
            $wrongPassword->json('message'),
            $unknownEmail->json('message')
        );

        $previousToken = $user->createToken('previous-device')->accessToken;
        $otherUser = $this->createUser('staff@arenaps.com', 'staf');
        $otherUserToken = $otherUser->createToken('other-user-device')->accessToken;

        $login = $this->postJson('/api/login', [
            'email' => $user->email,
            'password' => 'CorrectPassword123',
            'role' => 'admin',
        ]);

        $login->assertOk()
            ->assertJsonPath('success', true)
            ->assertJsonPath('data.user.role', 'admin')
            ->assertJsonMissingPath('data.token');

        $this->assertDatabaseCount('personal_access_tokens', 3);
        $this->assertDatabaseHas('personal_access_tokens', ['id' => $previousToken->id]);
        $this->assertDatabaseHas('personal_access_tokens', ['id' => $otherUserToken->id]);
        $this->assertAuthenticatedAs($user);
        $this->getJson('/api/me')->assertOk()->assertJsonPath('data.id', $user->id);

        $this->postJson('/api/logout')->assertOk();
        $this->assertSame(0, $user->tokens()->count());
        $this->assertDatabaseHas('personal_access_tokens', ['id' => $otherUserToken->id]);
        $this->app['auth']->forgetGuards();
        $this->getJson('/api/me')->assertUnauthorized();
    }

    public function test_staff_logout_records_a_timestamp_for_the_staff_status(): void
    {
        $user = $this->createUser('staff@arenaps.com', 'staf');

        $this->postJson('/api/login', [
            'email' => $user->email,
            'password' => 'CorrectPassword123',
            'role' => 'staf',
        ])->assertOk();

        $user->createToken('secondary-device');
        $this->assertSame(2, $user->tokens()->count());

        $this->postJson('/api/logout')
            ->assertOk()
            ->assertJsonPath('success', true);

        $this->assertSame(0, $user->tokens()->count());
        $this->assertSame(
            now()->timestamp,
            Cache::get('staff:last_logout:'.$user->id),
        );
    }

    public function test_login_is_rate_limited_after_five_failed_attempts(): void
    {
        $payload = [
            'email' => 'unknown@arenaps.com',
            'password' => 'WrongPassword123',
            'role' => 'staf',
        ];

        for ($attempt = 0; $attempt < 5; $attempt++) {
            $this->postJson('/api/login', $payload)->assertUnauthorized();
        }

        $this->postJson('/api/login', $payload)
            ->assertStatus(429)
            ->assertHeader('Retry-After')
            ->assertJsonPath('success', false);
    }

    public function test_login_rate_limit_tracks_the_same_email_across_ips(): void
    {
        $payload = [
            'email' => 'shared@arenaps.com',
            'password' => 'WrongPassword123',
            'role' => 'staf',
        ];

        for ($attempt = 1; $attempt <= 5; $attempt++) {
            $this->withServerVariables(['REMOTE_ADDR' => '198.51.100.'.$attempt])
                ->postJson('/api/login', $payload)
                ->assertUnauthorized();
        }

        $this->withServerVariables(['REMOTE_ADDR' => '198.51.100.6'])
            ->postJson('/api/login', $payload)
            ->assertStatus(429)
            ->assertHeader('Retry-After');
    }

    public function test_csrf_cookie_endpoint_allows_only_the_configured_frontend_origin(): void
    {
        $response = $this->get('/sanctum/csrf-cookie');

        $response->assertNoContent()
            ->assertHeader('Access-Control-Allow-Origin', 'http://localhost:5173')
            ->assertHeader('Access-Control-Allow-Credentials', 'true');

        $sessionCookie = collect($response->headers->getCookies())
            ->first(fn ($cookie) => $cookie->getName() === config('session.cookie'));

        $this->assertNotNull($sessionCookie);
        $this->assertTrue($sessionCookie->isHttpOnly());
    }

    private function createUser(string $email, string $role): User
    {
        return User::create([
            'name' => ucfirst($role),
            'username' => $role.'-'.uniqid(),
            'email' => $email,
            'password' => 'CorrectPassword123',
            'role' => $role,
        ]);
    }
}

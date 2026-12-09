<?php

use App\Http\Controllers\Api\ActivityLogController;
use App\Http\Controllers\Api\AssetController;
use App\Http\Controllers\Api\AuthController;
use App\Http\Controllers\Api\DocumentController;
use App\Http\Controllers\Api\ForgotPasswordController;
use App\Http\Controllers\Api\NotificationController;
use App\Http\Controllers\Api\PositionController;
use App\Http\Controllers\Api\ProfileController;
use App\Http\Controllers\Api\ResetPasswordController;
use App\Http\Controllers\Api\UserController;
use App\Http\Controllers\Api\VisitorController;
use App\Http\Controllers\Api\VisitorSignatureSettingController;
use Illuminate\Support\Facades\Route;

/*
|--------------------------------------------------------------------------
| SIPAKAI API  (prefix otomatis: /api)
|--------------------------------------------------------------------------
*/

// ---------- PUBLIK ----------
Route::post('auth/login', [AuthController::class, 'login'])->name('login')->middleware('throttle:10,1');
Route::post('auth/register', [AuthController::class, 'register'])->middleware('throttle:5,1'); // AUTH-02 (flag config)

// FORGOT-PASSWORD
Route::post('/forgot-password', [ForgotPasswordController::class, 'sendResetLink']);

// RESET-PASSWORD
Route::post('/reset-password', [ResetPasswordController::class, 'reset']);

// VST-01: buku tamu tanpa login
Route::middleware('throttle:30,1')->group(function () {
    // Check-in tamu
    Route::post('visitors', [VisitorController::class, 'store']);

    // List Tamu
    Route::get('visitors/daily', [VisitorController::class, 'daily']);

    // Pencarian berdasarkan nama atau nomor kartu
    Route::get('visitors/search', [VisitorController::class, 'search']);

    // Tanda tangan
    Route::get('visitors/{visitor}/visitor-signature',[VisitorController::class, 'publicVisitorSignature']);

    // Tanda Tanga 02
    Route::get('/visitors/{visitor}/officer-signature',[VisitorController::class, 'publicOfficerSignature']);

    // Check-out tamu dengan token
    Route::patch('visitors/{visitor}/checkout', [VisitorController::class, 'checkout']);
});

// ---------- TERAUTENTIKASI ----------
Route::middleware('auth:sanctum')->group(function () {
    Route::get('auth/me', [AuthController::class, 'me']);
    Route::post('auth/logout', [AuthController::class, 'logout']);

    // Profil & TTD digital (AUTH-03)
    Route::put('profile', [ProfileController::class, 'update']);
    Route::post('profile/signature', [ProfileController::class, 'uploadSignature']);
    Route::get('profile/signature', [ProfileController::class, 'showSignature']);
    Route::delete('profile/signature', [ProfileController::class, 'deleteSignature']);
    Route::post('profile/verify-pin', [ProfileController::class, 'verifyPin']);

    // Dropdown tujuan approval
    Route::get('approvers', [UserController::class, 'approvers']);

    // Dokumen (Module 2 & 3) + workflow (Module 5)
    Route::get('documents/schema', [DocumentController::class, 'schema']);
    Route::get('documents/inbox', [DocumentController::class, 'inbox']);
    Route::get('documents/approved-dsp01', [DocumentController::class, 'approvedDsp01']);
    Route::get('documents/import-template', [DocumentController::class, 'importTemplate']);
    Route::get('documents/reference-number', [DocumentController::class, 'referenceNumber']);
    Route::get('documents/next-number', [DocumentController::class, 'referenceNumber']);
    Route::post('documents/import', [DocumentController::class, 'import']);
    Route::post('documents/preview-pdf', [DocumentController::class, 'previewPdf']);
    Route::apiResource('documents', DocumentController::class);
    Route::match(['get', 'post'], 'documents/{document}/pull', [DocumentController::class, 'pullFromDsp01']);
    Route::get('documents/{document}/revision', [DocumentController::class, 'revisionForm']);
    Route::match(['post', 'put'], 'documents/{document}/revise', [DocumentController::class, 'revise']);
    Route::post('documents/{document}/submit', [DocumentController::class, 'submit']);
    Route::post('documents/{document}/action', [DocumentController::class, 'action']);
    Route::post('documents/{document}/sign', [DocumentController::class, 'sign']);
    Route::get('documents/{document}/pdf', [DocumentController::class, 'pdf']);

    // Master Aset & Jabatan (Read untuk semua user autentikasi)
    Route::get('assets/import-template', [AssetController::class, 'importTemplate']);
    Route::get('assets', [AssetController::class, 'index']);
    Route::get('assets/{asset}', [AssetController::class, 'show']);
    Route::get('assets/{asset}/history', [AssetController::class, 'history']);
    Route::get('positions/import-template', [PositionController::class, 'importTemplate']);
    Route::get('positions', [PositionController::class, 'index']);
    Route::get('positions/{position}', [PositionController::class, 'show']);

    // Notifikasi (Module Notifikasi & Bell Navbar)
    Route::get('notifications', [NotificationController::class, 'index']);
    Route::patch('notifications/{id}/read', [NotificationController::class, 'markAsRead']);
    Route::post('notifications/read-all', [NotificationController::class, 'markAllAsRead']);
    Route::delete('notifications/{id}', [NotificationController::class, 'destroy']);

    
    // Buku Tamu: Satpam, Admin & Super Admin
    Route::middleware('role:satpam,admin,super_admin')->group(function () {
        // Route khusus harus diletakkan sebelum route {visitor}
        Route::get('visitors/stats', [VisitorController::class, 'stats']);
        Route::get('visitors/export', [VisitorController::class, 'export']);

        Route::get('visitors', [VisitorController::class, 'index']);

        Route::get(
            'visitors/{visitor}/signature/{which}',
            [VisitorController::class, 'signature']
        )->whereIn('which', ['visitor', 'officer']);

        Route::patch(
            'visitors/{visitor}/confirm-checkout',
            [VisitorController::class, 'confirmCheckout']
        );

        Route::get('visitors/{visitor}', [VisitorController::class, 'show']);
    });

    // Buku tamu: Admin & Super Admin
    Route::middleware('role:admin,super_admin')->group(function () {
        // No. Ref laporan buku tamu (Admin & Super Admin)
        Route::post('visitors/report-reference', [VisitorController::class, 'createReportReference']);
        // Pengaturan TTD Petugas Default Bersama
        Route::get('visitor-settings/default-officer-signature',[VisitorSignatureSettingController::class, 'show']);
        Route::get('visitor-settings/default-officer-signature/image',[VisitorSignatureSettingController::class, 'image']);
        Route::put('visitor-settings/default-officer-signature',[VisitorSignatureSettingController::class, 'update']);
        Route::delete('visitor-settings/default-officer-signature',[VisitorSignatureSettingController::class, 'destroy']);

        Route::get('visitors/import-template', [VisitorController::class, 'importTemplate']);
        Route::post('visitors/import', [VisitorController::class, 'import']);
        Route::post('visitors/{visitor}', [VisitorController::class, 'update']);
        
        // Kelola Aset (Create, Import, Update, Delete)
        Route::post('assets/import', [AssetController::class, 'import']);
        Route::post('assets', [AssetController::class, 'store']);
        Route::match(['put', 'patch'], 'assets/{asset}', [AssetController::class, 'update']);
        Route::delete('assets/{asset}', [AssetController::class, 'destroy']);
    });

    // Manajemen user, audit log & master jabatan: Super Admin
    Route::middleware('role:super_admin')->group(function () {
        Route::get('users/stats', [UserController::class, 'stats']);
        Route::get('users/import-template', [UserController::class, 'importTemplate']);
        Route::post('users/import', [UserController::class, 'import']);
        Route::apiResource('users', UserController::class);
        Route::get('activity-logs/actions', [ActivityLogController::class, 'actions']);
        Route::get('activity-logs', [ActivityLogController::class, 'index']);
        Route::post('positions/import', [PositionController::class, 'import']);
        Route::post('positions', [PositionController::class, 'store']);
        Route::match(['put', 'patch'], 'positions/{position}', [PositionController::class, 'update']);
        Route::delete('positions/{position}', [PositionController::class, 'destroy']);
    });
});

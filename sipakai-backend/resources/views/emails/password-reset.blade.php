
<!DOCTYPE html>
<html lang="id">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>Reset Password SIPAKAI</title>
</head>

<body style="margin:0; padding:0; background-color:#f1f4f9; font-family:Arial, Helvetica, sans-serif; color:#263449;">

    <table role="presentation" width="100%" cellpadding="0" cellspacing="0"
        style="background-color:#f1f4f9; padding:40px 15px;">
        <tr>
            <td align="center">

                <table role="presentation" width="100%" cellpadding="0" cellspacing="0"
                    style="max-width:600px; background-color:#ffffff; border-radius:14px; overflow:hidden;">

                    <!-- HEADER -->
                    <tr>
                        <td align="center"
                            style="background-color:#0b2046; padding:38px 30px 34px;">

                            <div style="font-size:11px; letter-spacing:3px; font-weight:bold; color:#f59e0b; margin-bottom:12px;">
                                SISTEM INFORMASI
                            </div>

                            <div style="font-size:30px; line-height:36px; font-weight:800; letter-spacing:2px; color:#ffffff;">
                                SIPAKAI
                            </div>

                            <div style="font-size:11px; line-height:19px; letter-spacing:1px; color:#cbd5e1; margin-top:9px;">
                                SISTEM INFORMASI PENGELOLAAN ADMINISTRASI<br>
                                DAN DOKUMENTASI KAI
                            </div>

                            <div style="width:48px; height:4px; background-color:#f59e0b; margin:24px auto 0; border-radius:5px;"></div>

                        </td>
                    </tr>

                    <!-- CONTENT -->
                    <tr>
                        <td style="padding:42px 42px 35px;">

                            <div style="font-size:11px; font-weight:bold; letter-spacing:1.5px; color:#d97706; margin-bottom:13px;">
                                KEAMANAN AKUN
                            </div>

                            <h1 style="font-size:26px; line-height:34px; color:#0b2046; margin:0 0 18px; font-weight:700;">
                                Reset Password Anda
                            </h1>

                            <p style="font-size:14px; line-height:25px; color:#526176; margin:0 0 15px;">
                                Halo,
                            </p>

                            <p style="font-size:14px; line-height:25px; color:#526176; margin:0 0 25px;">
                                Kami menerima permintaan untuk mengatur ulang password akun SIPAKAI Anda.
                                Klik tombol di bawah ini untuk membuat password baru dan mendapatkan kembali akses ke akun Anda.
                            </p>

                            <!-- RESET BUTTON -->
                            <table role="presentation" cellpadding="0" cellspacing="0" width="100%">
                                <tr>
                                    <td align="center" style="padding:8px 0 28px;">
                                        <a href="{{ $resetUrl }}"
                                            style="display:inline-block; background-color:#f59e0b; color:#0b2046; text-decoration:none; font-size:14px; font-weight:bold; letter-spacing:0.3px; padding:16px 34px; border-radius:7px;">
                                            RESET PASSWORD
                                        </a>
                                    </td>
                                </tr>
                            </table>

                            <!-- EXPIRY NOTICE -->
                            <table role="presentation" width="100%" cellpadding="0" cellspacing="0"
                                style="background-color:#fff8e8; border:1px solid #fce7b2; border-radius:8px;">
                                <tr>
                                    <td width="42" valign="top" style="padding:16px 0 16px 16px;">
                                        <div style="font-size:20px; color:#d97706;">&#9200;</div>
                                    </td>
                                    <td style="padding:16px 16px 16px 8px;">
                                        <div style="font-size:13px; font-weight:bold; color:#92400e; margin-bottom:5px;">
                                            Perhatian
                                        </div>
                                        <div style="font-size:12px; line-height:20px; color:#875f24;">
                                            Link reset password ini hanya berlaku selama
                                            <strong>60 menit</strong> sejak email diterbitkan.
                                        </div>
                                    </td>
                                </tr>
                            </table>

                            <p style="font-size:13px; line-height:22px; color:#64748b; margin:27px 0 10px;">
                                Jika tombol di atas tidak dapat digunakan, salin dan buka tautan berikut melalui browser:
                            </p>

                            <div style="background-color:#f5f7fb; border-radius:7px; padding:13px 15px; font-size:12px; line-height:20px; word-break:break-all;">
                                <a href="{{ $resetUrl }}" style="color:#2456a6; text-decoration:underline;">
                                    {{ $resetUrl }}
                                </a>
                            </div>

                            <p style="font-size:13px; line-height:22px; color:#64748b; margin:25px 0 0;">
                                Apabila Anda tidak merasa meminta reset password, abaikan email ini.
                                Akun Anda tetap aman selama Anda tidak membagikan tautan ini kepada orang lain.
                            </p>

                            <div style="border-top:1px solid #e8edf3; margin-top:30px; padding-top:23px;">
                                <p style="font-size:13px; line-height:21px; color:#64748b; margin:0;">
                                    Salam,<br>
                                    <strong style="color:#0b2046; font-size:14px;">Tim SIPAKAI</strong>
                                </p>
                            </div>

                        </td>
                    </tr>

                    <!-- FOOTER -->
                    <tr>
                        <td align="center"
                            style="background-color:#0b2046; padding:24px 25px;">

                            <div style="font-size:12px; font-weight:bold; letter-spacing:1px; color:#ffffff;">
                                SIPAKAI
                            </div>

                            <div style="font-size:11px; line-height:19px; color:#cbd5e1; margin-top:8px;">
                                Sistem Informasi Pengelolaan Administrasi dan Dokumentasi KAI
                            </div>

                            <div style="font-size:10px; line-height:18px; color:#94a3b8; margin-top:15px;">
                                © 2026 PT Kereta Api Indonesia (Persero)<br>
                                Email ini dikirim secara otomatis. Mohon tidak membalas email ini.
                            </div>

                        </td>
                    </tr>

                </table>

                <div style="font-size:10px; line-height:18px; color:#94a3b8; text-align:center; margin-top:18px;">
                    Pesan ini ditujukan untuk keamanan akun SIPAKAI Anda.
                </div>

            </td>
        </tr>
    </table>

</body>
</html>

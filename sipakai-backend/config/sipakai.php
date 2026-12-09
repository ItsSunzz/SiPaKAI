<?php

return [
    // AUTH-02 (Nice to Have): registrasi mandiri. Role selalu dipaksa "user".
    'allow_self_register' => (bool) env('SIPAKAI_ALLOW_SELF_REGISTER', false),

    // Kata kunci jabatan yang dianggap pihak berwenang (Asmen, Manager, KDaop, VP).
    'approver_jabatan' => array_map('trim', explode(',', env('SIPAKAI_APPROVER_JABATAN', 'asmen,manager,kdaop,vp'))),

    'roles' => ['super_admin', 'admin', 'user', 'satpam'],

    // Disk privat untuk tanda tangan (storage/app/private).
    'signature_disk' => 'local',
];

<?php

namespace App\Notifications;

use App\Models\Dokumen;
use Illuminate\Bus\Queueable;
use Illuminate\Notifications\Notification;

class DocumentNotification extends Notification
{
    use Queueable;

    public function __construct(
        public Dokumen $document,
        public string $title,
        public string $message,
        public string $actionType, // 'need_approval' | 'approved' | 'rejected' | 'forwarded' | 'completed'
        public ?string $actorName = null,
        public array $extra = []
    ) {
    }

    /**
     * Get the notification's delivery channels.
     *
     * @return array<int, string>
     */
    public function via(object $notifiable): array
    {
        return ['database'];
    }

    /**
     * Get the array representation of the notification.
     *
     * @return array<string, mixed>
     */
    public function toArray(object $notifiable): array
    {
        return array_merge([
            'document_id' => $this->document->id,
            'document_number' => $this->document->number ?? $this->document->nomor,
            'document_type' => $this->document->type ?? $this->document->tipe,
            'title' => $this->title,
            'message' => $this->message,
            'action_type' => $this->actionType,
            'actor_name' => $this->actorName,
        ], $this->extra);
    }
}

import { Injectable } from '@nestjs/common';
import { html, type Mailable } from '@nestjs/mail';

export interface ReviewReminderData {
  displayName: string;
  dueCount: number;
  newCount: number;
  reviewUrl: string;
  /** A message that only checks the delivery setup. */
  test?: boolean;
}

/** The daily "you have grammar to review" email. */
@Injectable()
export class ReviewReminderMail implements Mailable<ReviewReminderData> {
  render({
    displayName,
    dueCount,
    newCount,
    reviewUrl,
    test,
  }: ReviewReminderData) {
    const body = test
      ? html`<p>这是一封测试邮件，说明提醒功能已经配置好。</p>`
      : html`<p>
          今天有 <strong>${dueCount}</strong> 条语法到了复习时间，另有
          <strong>${newCount}</strong> 条新语法等你开始学习。
        </p>`;

    return {
      subject: test
        ? 'Grammar Pool 提醒邮件测试'
        : `今天有 ${dueCount + newCount} 条语法待复习`,
      html: html`
        <p>${displayName}，你好：</p>
        ${body}
        <p><a href="${reviewUrl}">开始复习</a></p>
        <p>—— Grammar Pool</p>
      `,
    };
  }
}

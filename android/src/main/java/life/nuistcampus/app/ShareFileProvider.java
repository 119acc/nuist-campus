package life.nuistcampus.app;

import android.content.ContentProvider;
import android.content.ContentValues;
import android.database.Cursor;
import android.database.MatrixCursor;
import android.net.Uri;
import android.os.ParcelFileDescriptor;
import android.provider.OpenableColumns;
import java.io.File;
import java.io.FileNotFoundException;

/** 只读内容提供者：把缓存目录 share/ 下的分享图片以 content:// 授权给系统分享目标。 */
public class ShareFileProvider extends ContentProvider {
    static final String AUTHORITY = "life.nuistcampus.app.share";

    @Override public boolean onCreate() {
        return true;
    }

    private File fileFor(Uri uri) {
        String path = uri.getPath();
        if (path == null || path.length() < 2) return null;
        String name = path.substring(1);
        if (name.contains("/") || name.contains("\\") || name.contains("..") || name.isEmpty())
            return null;
        File dir = new File(getContext().getCacheDir(), "share");
        File f = new File(dir, name);
        try {
            if (!f.getCanonicalPath().startsWith(dir.getCanonicalPath() + File.separator))
                return null;
        } catch (Exception e) {
            return null;
        }
        return f.isFile() ? f : null;
    }

    @Override public ParcelFileDescriptor openFile(Uri uri, String mode) throws FileNotFoundException {
        File f = fileFor(uri);
        if (f == null) throw new FileNotFoundException("not found");
        return ParcelFileDescriptor.open(f, ParcelFileDescriptor.MODE_READ_ONLY);
    }

    @Override public String getType(Uri uri) {
        return "image/png";
    }

    @Override public Cursor query(
        Uri uri, String[] projection, String selection, String[] selectionArgs, String sortOrder
    ) {
        File f = fileFor(uri);
        if (f == null) return null;
        String[] cols = projection != null
            ? projection
            : new String[] {OpenableColumns.DISPLAY_NAME, OpenableColumns.SIZE};
        MatrixCursor cursor = new MatrixCursor(cols, 1);
        Object[] row = new Object[cols.length];
        for (int i = 0; i < cols.length; i++) {
            if (OpenableColumns.DISPLAY_NAME.equals(cols[i])) row[i] = f.getName();
            else if (OpenableColumns.SIZE.equals(cols[i])) row[i] = f.length();
            else row[i] = null;
        }
        cursor.addRow(row);
        return cursor;
    }

    @Override public Uri insert(Uri uri, ContentValues values) {
        return null;
    }

    @Override public int delete(Uri uri, String selection, String[] selectionArgs) {
        return 0;
    }

    @Override public int update(Uri uri, ContentValues values, String selection, String[] selectionArgs) {
        return 0;
    }
}
